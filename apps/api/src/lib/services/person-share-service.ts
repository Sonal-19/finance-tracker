import { db } from "$/db";
import {
  personSharesTable as P,
  type SelectPersonShare,
  settlementClaimsTable as C,
  settlementsTable,
} from "$/db/schema";
import { AppError } from "$/lib/errors";
import { csvEscape } from "$/lib/utils";
import { formatAmount } from "$/lib/utils/money";
import { today } from "$/lib/utils/period";
import type {
  CreatePersonShare,
  PersonShareBody,
  SettlementClaim,
} from "$/lib/validations/person-share-validations";
import { and, eq } from "drizzle-orm";

import { peopleService } from "./people-service";
import {
  claimQuery,
  entries,
  findQuery,
  listQuery,
  ownerClaimsQuery,
  pendingClaimsQuery,
  recordViewQuery,
  serialize,
  serializeClaim,
} from "./person-share-queries";
import { rateLimitService } from "./rate-limit-service";
import { deliver } from "./reminder-delivery";
import {
  checkSharePassword,
  claimAttempt,
  type CookieReader,
  insertWithToken,
  isExpired,
  isUnlocked,
  LINK_NOT_FOUND,
  linkValues,
  LOCKED,
  lookupFrom,
  newShareSecret,
  safeFileName,
  shareCookieValue,
  unlockAttempt,
} from "./share-link";
import { userCacheService } from "./user-cache-service";

const cookieName = (s: SelectPersonShare) => `pshare_${s.id}`;

async function values(body: PersonShareBody) {
  return {
    ...(await linkValues(body)),
    ...(body.participants && { participants: body.participants }),
  };
}

class PersonShareService {
  async list(userId: number, personId?: number) {
    const rows = await listQuery(personId ? "person" : "all").execute({
      userId,
      personId,
    });
    return rows.map(serialize);
  }

  async create(userId: number, body: CreatePersonShare) {
    const { personId, ...rest } = body;
    const [person] = await peopleService.owned(userId, [personId]);
    if (!person) throw new AppError(404, "Person not found");
    const row = {
      secret: newShareSecret(),
      ...(await values(rest)),
      userId,
      personId,
    };
    const [created] = await insertWithToken((token) =>
      db
        .insert(P)
        .values({ ...row, token })
        .returning(),
    );
    return serialize(created!);
  }

  async update(userId: number, id: number, body: PersonShareBody) {
    const [row] = await db
      .update(P)
      .set({ ...(await values(body)), updatedAt: new Date() })
      .where(and(eq(P.id, id), eq(P.userId, userId)))
      .returning();
    if (!row) throw new AppError(404, "Link not found");
    return serialize(row);
  }

  async remove(userId: number, id: number) {
    const [row] = await db
      .delete(P)
      .where(and(eq(P.id, id), eq(P.userId, userId)))
      .returning({ id: P.id });
    if (!row) throw new AppError(404, "Link not found");
  }

  async claims(userId: number, personId?: number) {
    const rows = await ownerClaimsQuery(personId ? "person" : "all").execute({
      userId,
      personId,
    });
    return rows.map(serializeClaim);
  }

  async confirmClaim(userId: number, id: number) {
    const claim = await claimQuery.execute({ id, userId });
    if (!claim) throw new AppError(404, "Payment report not found");
    if (claim.status !== "pending")
      throw new AppError(409, "You already answered this one");
    const [person] = await peopleService.owned(userId, [claim.personId]);
    if (!person) throw new AppError(404, "Person not found");
    const done = await db.transaction(async (tx) => {
      const [won] = await tx
        .update(C)
        .set({ status: "confirmed", decidedAt: new Date() })
        .where(and(eq(C.id, claim.id), eq(C.status, "pending")))
        .returning({ id: C.id });
      if (!won) return false;
      const [st] = await tx
        .insert(settlementsTable)
        .values({
          userId,
          personId: person.id,
          direction: "received",
          amount: claim.amount,
          date: today(),
          note:
            [claim.note, claim.reference && `Ref ${claim.reference}`]
              .filter(Boolean)
              .join(" · ") || "Reported on their link",
        })
        .returning({ id: settlementsTable.id });
      await tx
        .update(C)
        .set({ settlementId: st!.id })
        .where(eq(C.id, claim.id));
      return true;
    });
    if (!done) throw new AppError(409, "You already answered this one");
    return `Recorded ${formatAmount(claim.amount)} from ${person.name}`;
  }

  async dismissClaim(userId: number, id: number) {
    const [row] = await db
      .update(C)
      .set({ status: "dismissed", decidedAt: new Date() })
      .where(and(eq(C.id, id), eq(C.userId, userId), eq(C.status, "pending")))
      .returning({ id: C.id });
    if (!row) throw new AppError(404, "Payment report not found");
  }

  async find(token: string) {
    const [row] = await findQuery.execute({ token });
    if (!row || isExpired(row.share)) return undefined;
    return row;
  }

  async #found(token: string, ip: string) {
    const found = await lookupFrom(ip, () => this.find(token));
    if (!found) throw new AppError(404, LINK_NOT_FOUND);
    return found;
  }

  async #opened(token: string, ip: string, cookies: CookieReader) {
    const found = await this.#found(token, ip);
    if (!isUnlocked(found.share, cookies(cookieName(found.share))))
      throw new AppError(401, LOCKED);
    return found;
  }

  #pendingClaims(shareId: number) {
    return pendingClaimsQuery.execute({ shareId });
  }

  async view(
    token: string,
    ip: string,
    cookies: CookieReader,
    viewerId?: number,
  ) {
    const { share, person } = await this.#found(token, ip);
    const owner = await userCacheService.get(share.userId);
    const ownerName = owner?.name ?? "Someone";
    if (!isUnlocked(share, cookies(cookieName(share))))
      return { locked: true as const, ownerName };
    if (viewerId !== share.userId) this.#recordView(share);
    return {
      locked: false as const,
      ownerName,
      personName: person.name,
      message: share.message,
      participants: share.participants,
      upi: share.upiId
        ? {
            id: share.upiId,
            payeeName: share.payeeName ?? ownerName,
            button: share.payButton,
          }
        : null,
      pendingClaims: await this.#pendingClaims(share.id),
      ...(await entries(share, ownerName)),
    };
  }

  async unlock(token: string, ip: string, password: string) {
    const key = `pshare-unlock:${token}:${ip}`;
    unlockAttempt(key);
    const { share } = await this.#found(token, ip);
    await checkSharePassword(share, password);
    rateLimitService.reset(key);
    return { name: cookieName(share), value: shareCookieValue(share) };
  }

  async reportPayment(
    token: string,
    ip: string,
    cookies: CookieReader,
    body: SettlementClaim,
  ) {
    const { share, person } = await this.#opened(token, ip, cookies);
    claimAttempt(
      `pshare-claim:${share.id}:${ip}`,
      (await this.#pendingClaims(share.id)).length,
    );
    const [claim] = await db
      .insert(C)
      .values({
        userId: share.userId,
        personId: share.personId,
        shareId: share.id,
        amount: body.amount,
        reference: body.reference?.trim() || null,
        note: body.note?.trim() || null,
      })
      .returning({ id: C.id });
    deliver({
      userId: share.userId,
      kind: "payment",
      title: `${person.name} says they paid you`,
      body: `${formatAmount(body.amount)} · confirm it to update your balance`,
      url: `/split/people/${person.id}`,
      dedupeKey: `settlement-claim:${claim!.id}`,
    }).catch(console.error);
    const owner = await userCacheService.get(share.userId);
    return `Sent. ${owner?.name ?? "They"} will confirm once they see the money.`;
  }

  async csv(token: string, ip: string, cookies: CookieReader) {
    const { share, person } = await this.#opened(token, ip, cookies);
    const owner = await userCacheService.get(share.userId);
    const ownerName = owner?.name ?? "Owner";
    const { activity } = await entries(share, ownerName);
    const money = (n: number) => (n / 100).toFixed(2);
    const lines = activity.map((a) =>
      (a.kind === "split"
        ? [
            a.date,
            "Bill",
            a.agreement === "awaiting"
              ? `${a.description} (not agreed yet)`
              : a.description,
            a.paidBy.name,
            money(a.total),
            money(a.yourShare),
            money(a.effect),
            money(a.balanceAfter),
          ]
        : [
            a.date,
            a.direction === "you_paid" ? "You paid" : "You received",
            a.status === "pending"
              ? [a.note, "waiting for confirmation"].filter(Boolean).join(" · ")
              : a.note,
            "",
            "",
            "",
            money(a.effect),
            money(a.balanceAfter),
          ]
      )
        .map(csvEscape)
        .join(","),
    );
    return {
      fileName: `${safeFileName(`${person.name}-${ownerName}`)}-splits.csv`,
      body: [
        "Date,Type,Description,Paid by,Bill (INR),Your share (INR),You owe +/− (INR),Balance (INR)",
        ...lines,
      ].join("\n"),
    };
  }

  #recordView(share: SelectPersonShare) {
    recordViewQuery
      .execute({ id: share.id, updatedAt: share.updatedAt })
      .catch(console.error);
  }
}

export const personShareService = new PersonShareService();
