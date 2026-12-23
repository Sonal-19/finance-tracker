import { db } from "$/db";
import { anyOf, p, param, variants } from "$/db/prepared";
import {
  categoriesTable,
  peopleTable,
  personSharesTable as P,
  type SelectPersonShare,
  type SelectSettlementClaim,
  settlementClaimsTable as C,
  settlementsTable,
  sharedSplitPrefsTable,
  splitGroupsTable,
  splitSharesTable,
  splitsTable,
} from "$/db/schema";
import { AppError } from "$/lib/errors";
import { csvEscape } from "$/lib/utils";
import { amountOf, formatAmount } from "$/lib/utils/money";
import { today } from "$/lib/utils/period";
import type {
  CreatePersonShare,
  PersonShareBody,
  SettlementClaim,
} from "$/lib/validations/person-share-validations";
import { and, desc, eq, inArray, ne, or, sql } from "drizzle-orm";

import { peopleService } from "./people-service";
import { rateLimitService } from "./rate-limit-service";
import { deliver } from "./reminder-service";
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
} from "./share-service";
import { splitBalanceService } from "./split-balance-service";
import { userCacheService } from "./user-cache-service";

/** Bills and payments a person's page lists at most (newest first). */
export const PERSON_SHARE_ROW_LIMIT = 2000;

const findQuery = db
  .select({ share: P, person: peopleTable })
  .from(P)
  .innerJoin(peopleTable, eq(peopleTable.id, P.personId))
  .where(eq(P.token, p("token")))
  .limit(1)
  .prepare("person_share_find");

const claimQuery = db.query.settlementClaimsTable
  .findFirst({ where: { id: p("id"), userId: p("userId") } })
  .prepare("person_share_claim");

const pendingClaimsQuery = db.query.settlementClaimsTable
  .findMany({
    where: { shareId: p("shareId"), status: "pending" },
    columns: { id: true, amount: true, createdAt: true },
    orderBy: { id: "desc" },
  })
  .prepare("person_share_pending_claims");

const cookieName = (s: SelectPersonShare) => `pshare_${s.id}`;

/** The owner's view of a link: no password hash, no cookie secret. */
const serialize = ({
  passwordHash,
  secret: _secret,
  userId: _userId,
  ...s
}: SelectPersonShare) => ({
  ...s,
  protection: passwordHash ? ("password" as const) : ("open" as const),
  expired: isExpired(s),
});

const serializeClaim = (c: SelectSettlementClaim) => ({
  id: c.id,
  personId: c.personId,
  amount: c.amount,
  reference: c.reference,
  note: c.note,
  status: c.status,
  createdAt: c.createdAt,
});

const billsQuery = db
  .select({
    split: splitsTable,
    group: {
      id: splitGroupsTable.id,
      name: splitGroupsTable.name,
      icon: splitGroupsTable.icon,
      color: splitGroupsTable.color,
    },
    category: {
      name: categoriesTable.name,
      icon: categoriesTable.icon,
      color: categoriesTable.color,
    },
    /** The person's account hasn't agreed to it yet: it doesn't count. */
    waiting: sql<number>`(select count(*) from ${sharedSplitPrefsTable} pr join ${peopleTable} ap on ap.linked_user_id = pr.user_id where pr.split_id = ${splitsTable.id} and ap.id = ${p("personId")} and pr.decision = 'awaiting')::int`,
  })
  .from(splitsTable)
  .leftJoin(splitGroupsTable, eq(splitGroupsTable.id, splitsTable.groupId))
  .leftJoin(categoriesTable, eq(categoriesTable.id, splitsTable.categoryId))
  .where(
    and(
      eq(splitsTable.userId, p("userId")),
      or(
        eq(splitsTable.paidByPersonId, p("personId")),
        inArray(
          splitsTable.id,
          db
            .select({ id: splitSharesTable.splitId })
            .from(splitSharesTable)
            .where(eq(splitSharesTable.personId, p("personId"))),
        ),
      ),
    ),
  )
  .orderBy(desc(splitsTable.date), desc(splitsTable.id))
  .limit(PERSON_SHARE_ROW_LIMIT)
  .prepare("person_share_bills");

const paymentsQuery = db
  .select()
  .from(settlementsTable)
  .where(
    and(
      eq(settlementsTable.userId, p("userId")),
      eq(settlementsTable.personId, p("personId")),
      ne(settlementsTable.status, "rejected"),
    ),
  )
  .orderBy(desc(settlementsTable.date), desc(settlementsTable.id))
  .limit(PERSON_SHARE_ROW_LIMIT)
  .prepare("person_share_payments");

const billSharesQuery = db
  .select({
    splitId: splitSharesTable.splitId,
    personId: splitSharesTable.personId,
    amount: splitSharesTable.amount,
    name: peopleTable.name,
  })
  .from(splitSharesTable)
  .leftJoin(peopleTable, eq(peopleTable.id, splitSharesTable.personId))
  .where(anyOf(splitSharesTable.splitId, "ids"))
  .orderBy(splitSharesTable.id)
  .prepare("person_share_bill_shares");

const payersQuery = db
  .select({ id: peopleTable.id, name: peopleTable.name })
  .from(peopleTable)
  .where(and(eq(peopleTable.userId, p("userId")), anyOf(peopleTable.id, "ids")))
  .prepare("person_share_payers");

const listQuery = variants((shape: "all" | "person") =>
  db.query.personSharesTable
    .findMany({
      where: {
        userId: p("userId"),
        ...(shape === "person" && { personId: p("personId") }),
      },
      orderBy: { id: "desc" },
    })
    .prepare(`person_share_list_${shape}`),
);

const ownerClaimsQuery = variants((shape: "all" | "person") =>
  db.query.settlementClaimsTable
    .findMany({
      where: {
        userId: p("userId"),
        status: "pending",
        ...(shape === "person" && { personId: p("personId") }),
      },
      orderBy: { id: "desc" },
    })
    .prepare(`person_share_owner_claims_${shape}`),
);

const recordViewQuery = db
  .update(P)
  .set({
    viewCount: sql`${P.viewCount} + 1`,
    lastViewedAt: sql`now()`,
    updatedAt: param<Date>("updatedAt"),
  })
  .where(eq(P.id, p("id")))
  .prepare("person_share_record_view");

async function values(body: PersonShareBody) {
  return {
    ...(await linkValues(body)),
    ...(body.participants && { participants: body.participants }),
  };
}

/**
 * Everything between the owner and one person, from the person's side:
 * every bill they were on or paid, payments both ways, a running balance
 * and the balance now. `effect` / `net` > 0 = the person owes the owner.
 * Bills a third person paid are listed, but don't move this balance (the
 * same rule as `splitBalanceService.ofPeople`).
 */
async function entries(share: SelectPersonShare, ownerName: string) {
  const userId = share.userId;
  const personId = share.personId;
  const [balances, splitRows, settlementRows] = await Promise.all([
    splitBalanceService.ofPeople(userId),
    billsQuery.execute({ userId, personId }),
    paymentsQuery.execute({ userId, personId }),
  ]);

  const splitIds = splitRows.map((r) => r.split.id);
  const shareRows = splitIds.length
    ? await billSharesQuery.execute({ ids: splitIds })
    : [];
  const payerIds = [
    ...new Set(
      splitRows
        .map((r) => r.split.paidByPersonId)
        .filter((x): x is number => !!x && x !== personId),
    ),
  ];
  const payers = payerIds.length
    ? await payersQuery.execute({ userId, ids: payerIds })
    : [];
  const showOthers = share.participants === "shown";

  const bills = splitRows.map(({ split: s, group, category, waiting }) => {
    const shares = shareRows.filter((x) => x.splitId === s.id);
    const yours = shares.find((x) => x.personId === personId)?.amount ?? 0;
    const owners = shares.find((x) => x.personId === null)?.amount ?? 0;
    const paidBy =
      s.paidByPersonId === null
        ? { kind: "owner" as const, name: ownerName }
        : s.paidByPersonId === personId
          ? { kind: "you" as const, name: "You" }
          : {
              kind: "other" as const,
              name: showOthers
                ? (payers.find((p) => p.id === s.paidByPersonId)?.name ??
                  "Someone")
                : "Someone else",
            };
    const effect = waiting
      ? 0
      : paidBy.kind === "owner"
        ? yours
        : paidBy.kind === "you"
          ? -owners
          : 0;
    return {
      kind: "split" as const,
      key: `s${s.id}`,
      id: s.id,
      date: s.date,
      description: s.description,
      note: s.note,
      method: s.method,
      total: amountOf(s.total),
      group,
      category,
      paidBy,
      /** `awaiting` = not agreed to yet, so it's not in the balance. */
      agreement: waiting ? ("awaiting" as const) : ("counted" as const),
      yourShare: amountOf(yours),
      ownerShare: amountOf(owners),
      effect: amountOf(effect),
      people: shares.length,
      shares: showOthers
        ? shares.map((x) => ({
            who:
              x.personId === null
                ? ("owner" as const)
                : x.personId === personId
                  ? ("you" as const)
                  : ("other" as const),
            name:
              x.personId === null
                ? ownerName
                : x.personId === personId
                  ? "You"
                  : (x.name ?? "Someone"),
            amount: amountOf(x.amount),
          }))
        : [],
    };
  });
  const payments = settlementRows.map((st) => ({
    kind: "settlement" as const,
    key: `p${st.id}`,
    id: st.id,
    date: st.date,
    /** From the viewer's side. */
    direction:
      st.direction === "received"
        ? ("you_paid" as const)
        : ("you_received" as const),
    amount: amountOf(st.amount),
    note: st.note,
    /** `pending` = not confirmed yet, so it's not in the balance. */
    status: st.status,
    effect:
      st.status !== "confirmed"
        ? 0
        : st.direction === "received"
          ? -amountOf(st.amount)
          : amountOf(st.amount),
  }));

  // Oldest first to build the running balance, then newest first to show.
  const ordered = [...bills, ...payments].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.kind === b.kind ? a.id - b.id : a.kind === "split" ? -1 : 1),
  );
  let running = 0;
  const activity = ordered
    .map((a) => {
      running += a.effect;
      return { ...a, balanceAfter: Math.round(running) };
    })
    .reverse();

  const b = splitBalanceService.toRupees(balances.get(personId));
  return {
    activity,
    truncated:
      splitRows.length >= PERSON_SHARE_ROW_LIMIT ||
      settlementRows.length >= PERSON_SHARE_ROW_LIMIT,
    groups: [
      ...new Map(
        bills.flatMap((x) => (x.group ? [[x.group.id, x.group]] : [])),
      ).values(),
    ],
    totals: {
      bills: bills.length,
      /** What the bills cost the viewer in all. */
      yourShare: bills.reduce((n, x) => n + x.yourShare, 0),
      /** From bills: what they owe the owner / the owner owes them. */
      youOwe: b.owedToMe,
      owedToYou: b.iOwe,
      /** Money that changed hands. */
      youPaid: b.received,
      youReceived: b.paid,
      /** > 0 = the viewer owes the owner. */
      net: b.net,
    },
  };
}

/** Public links for people the user splits with (`/p/<token>`) and the
 * "I've paid you back" reports they collect (a settlement once confirmed). */
class PersonShareService {
  /* ----- the owner's side ----- */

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

  /** Records the reported payment as money received from that person;
   * returns the confirmation message. */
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

  /* ----- what the person holding the link sees ----- */

  /** A link with its person, or undefined when unknown or expired. */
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

  /** Checks the password; returns the unlock cookie to set. */
  async unlock(token: string, ip: string, password: string) {
    const key = `pshare-unlock:${token}:${ip}`;
    unlockAttempt(key);
    const { share } = await this.#found(token, ip);
    await checkSharePassword(share, password);
    rateLimitService.reset(key);
    return { name: cookieName(share), value: shareCookieValue(share) };
  }

  /** "I've paid you back": only a report for the owner to confirm. */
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
