import { and, eq, sql } from "drizzle-orm";
import { db } from "$/db";
import { settlementsTable as ST } from "$/db/schema";
import { AppError } from "$/lib/errors";
import { formatAmount } from "$/lib/utils/money";
import { today } from "$/lib/utils/period";
import type { CreateSettlement } from "$/lib/validations/settlement-validations";
import {
  markSettlementCardsRemoved,
  postSettlementCard,
  sharesGroup,
} from "./chat-service";
import { peopleService } from "./people-service";
import { splitGroupService } from "./split-group-service";

const p = (name: string) => sql.placeholder(name);

const byClientIdQuery = db.query.settlementsTable
  .findFirst({
    where: { userId: p("userId"), clientId: p("clientId") },
    columns: { id: true },
  })
  .prepare("settlement_by_client_id");

class SettlementService {
  /**
   * A payment between the user and one person. `groupId` is the group it was
   * recorded from (the owner's, or one both are in when a member pays the
   * owner back from the group chat) so its card lands in that chat. A retried
   * offline create (same `clientId`) is a no-op.
   */
  async create(userId: number, body: CreateSettlement) {
    const [person] = await peopleService.owned(userId, [body.personId]);
    if (!person) throw new AppError(404, "Person not found");
    if (
      body.groupId &&
      !(await splitGroupService.owned(userId, body.groupId)) &&
      !(await sharesGroup(userId, person.linkedUserId, body.groupId))
    )
      throw new AppError(404, "Group not found");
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
        clientId: body.clientId ?? null,
      })
      .onConflictDoNothing()
      .returning({ id: ST.id });
    const id =
      row?.id ??
      (await byClientIdQuery.execute({ userId, clientId: body.clientId! }))
        ?.id ??
      null;
    // A retry (no new row) already has its card.
    if (row)
      void postSettlementCard(row.id).catch((e) =>
        console.error("[Chat] payment card", e),
      );
    return {
      id,
      message:
        body.direction === "received"
          ? `Recorded ${formatAmount(body.amount)} from ${person.name}`
          : `Recorded ${formatAmount(body.amount)} paid to ${person.name}`,
    };
  }

  /** Its chat cards say it was removed (they lose the link on delete). */
  async remove(userId: number, id: number) {
    await markSettlementCardsRemoved(userId, id);
    const [row] = await db
      .delete(ST)
      .where(and(eq(ST.id, id), eq(ST.userId, userId)))
      .returning({ id: ST.id });
    if (!row) throw new AppError(404, "Payment not found");
  }
}

export const settlementService = new SettlementService();
