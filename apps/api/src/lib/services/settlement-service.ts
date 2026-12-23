import { db } from "$/db";
import { p } from "$/db/prepared";
import {
  peopleTable as P,
  settlementsTable as ST,
  usersTable,
} from "$/db/schema";
import { AppError } from "$/lib/errors";
import { amountOf, formatAmount } from "$/lib/utils/money";
import { today } from "$/lib/utils/period";
import type { CreateSettlement } from "$/lib/validations/settlement-validations";
import { and, desc, eq, inArray, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import {
  patchSettlementCards,
  postSettlementCard,
  postSettlementDecision,
  sharesGroup,
} from "./chat-service";
import { peopleService } from "./people-service";
import { deliver } from "./reminder-service";
import { splitGroupService } from "./split-group-service";

const byClientIdQuery = db.query.settlementsTable
  .findFirst({
    where: { userId: p("userId"), clientId: p("clientId") },
    columns: { id: true, status: true },
  })
  .prepare("settlement_by_client_id");

const payer = alias(usersTable, "payer");
const mine = alias(P, "my_person");

/** Payments between app users still waiting for the payee, from either side. */
const pendingQuery = db
  .select({
    id: ST.id,
    amount: ST.amount,
    date: ST.date,
    note: ST.note,
    byUserId: ST.userId,
    byName: payer.name,
    toName: P.name,
    toPersonId: P.id,
    toUserId: P.linkedUserId,
    /** The payer among this user's own people, if they have them there. */
    payerPersonId: mine.id,
  })
  .from(ST)
  .innerJoin(P, eq(P.id, ST.personId))
  .innerJoin(payer, eq(payer.id, ST.userId))
  .leftJoin(
    mine,
    and(eq(mine.userId, p("userId")), eq(mine.linkedUserId, ST.userId)),
  )
  .where(
    and(
      eq(ST.status, "pending"),
      or(eq(P.linkedUserId, p("userId")), eq(ST.userId, p("userId"))),
    ),
  )
  .orderBy(desc(ST.createdAt))
  .prepare("settlement_pending");

const chatUrl = (groupId: number | null, otherId: number) =>
  groupId ? `/chat/g${groupId}` : `/chat/u${otherId}`;

class SettlementService {
  /**
   * A payment between the user and one person. "I paid them" to someone on the
   * app stays pending until they confirm it; "they paid me" is the payee's own
   * word, so it counts at once. `groupId` is the group it was
   * recorded from (the owner's, or one both are in when a member pays the
   * owner back from the group chat) so its card lands in that chat. A retried
   * offline create (same `clientId`) is a no-op.
   */
  async create(user: { id: number; name: string }, body: CreateSettlement) {
    const userId = user.id;
    const [person] = await peopleService.owned(userId, [body.personId]);
    if (!person) throw new AppError(404, "Person not found");
    if (
      body.groupId &&
      !(await splitGroupService.owned(userId, body.groupId)) &&
      !(await sharesGroup(userId, person.linkedUserId, body.groupId))
    )
      throw new AppError(404, "Group not found");
    const payee = body.direction === "paid" ? person.linkedUserId : null;
    const [row] = await db
      .insert(ST)
      .values({
        userId,
        personId: person.id,
        groupId: body.groupId ?? null,
        direction: body.direction,
        amount: body.amount,
        date: body.date ?? today(),
        note: body.note?.trim() || null,
        status: payee ? "pending" : "confirmed",
        clientId: body.clientId ?? null,
      })
      .onConflictDoNothing()
      .returning({ id: ST.id, status: ST.status });
    const saved =
      row ??
      (await byClientIdQuery.execute({ userId, clientId: body.clientId! }));
    const amount = formatAmount(body.amount);
    // A retry (no new row) already has its card.
    if (row) {
      void postSettlementCard(row.id).catch((e) =>
        console.error("[Chat] payment card", e),
      );
      if (payee)
        void deliver({
          userId: payee,
          kind: "payment",
          title: `${user.name} says they paid you`,
          body: `${amount} · confirm it to update your balance`,
          url: chatUrl(body.groupId ?? null, userId),
          dedupeKey: `settlement:${row.id}`,
          silent: true,
        }).catch((e) => console.error("[Settlement] notify", e));
    }
    return {
      id: saved?.id ?? null,
      status: saved?.status ?? null,
      message:
        body.direction === "received"
          ? `Recorded ${amount} from ${person.name}`
          : payee
            ? `Sent. ${person.name} has to confirm the ${amount}`
            : `Recorded ${amount} paid to ${person.name}`,
    };
  }

  /** What waits for my yes, and what I'm waiting on from others. */
  async pending(userId: number) {
    const rows = await pendingQuery.execute({ userId });
    const shown = (r: (typeof rows)[number]) => ({
      id: r.id,
      amount: amountOf(r.amount),
      date: r.date,
      note: r.note,
    });
    return {
      toConfirm: rows
        .filter((r) => r.toUserId === userId)
        .map((r) => ({
          ...shown(r),
          name: r.byName,
          userId: r.byUserId,
          personId: r.payerPersonId,
        })),
      waiting: rows
        .filter((r) => r.byUserId === userId)
        .map((r) => ({
          ...shown(r),
          name: r.toName,
          userId: r.toUserId,
          personId: r.toPersonId as number | null,
        })),
    };
  }

  /** Only the one who was paid answers, once. */
  async decide(
    user: { id: number; name: string },
    id: number,
    status: "confirmed" | "rejected",
  ) {
    const [row] = await db
      .update(ST)
      .set({ status, decidedAt: new Date() })
      .where(
        and(
          eq(ST.id, id),
          eq(ST.status, "pending"),
          inArray(
            ST.personId,
            db.select({ id: P.id }).from(P).where(eq(P.linkedUserId, user.id)),
          ),
        ),
      )
      .returning();
    if (!row)
      throw new AppError(404, "This payment isn't waiting for you any more");
    void postSettlementDecision(row, user).catch((e) =>
      console.error("[Chat] payment decision", e),
    );
    const amount = formatAmount(row.amount);
    void deliver({
      userId: row.userId,
      kind: "payment",
      title:
        status === "confirmed"
          ? `${user.name} confirmed your payment`
          : `${user.name} hasn't received your payment`,
      body:
        status === "confirmed"
          ? `${amount} now counts in your balance.`
          : `${amount} doesn't count. Sort it out in the chat, or record it again.`,
      url: chatUrl(row.groupId, user.id),
      dedupeKey: `settlement:${row.id}:${status}`,
      silent: true,
    }).catch((e) => console.error("[Settlement] notify", e));
    return status === "confirmed"
      ? `${amount} confirmed`
      : "Marked as not received";
  }

  /** Its chat cards say it was removed (they lose the link on delete). */
  async remove(userId: number, id: number) {
    const own = await db.query.settlementsTable.findFirst({
      where: { id, userId },
      columns: { id: true },
    });
    if (!own) throw new AppError(404, "Payment not found");
    await patchSettlementCards(id, { removed: true });
    await db.delete(ST).where(and(eq(ST.id, id), eq(ST.userId, userId)));
  }
}

export const settlementService = new SettlementService();
