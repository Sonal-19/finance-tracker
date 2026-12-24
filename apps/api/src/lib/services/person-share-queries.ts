import { db } from "$/db";
import { anyOf, p, param, variants } from "$/db/prepared";
import {
  categoriesTable,
  peopleTable,
  personSharesTable as P,
  type SelectPersonShare,
  type SelectSettlementClaim,
  settlementsTable,
  sharedSplitPrefsTable,
  splitGroupsTable,
  splitSharesTable,
  splitsTable,
} from "$/db/schema";
import { amountOf } from "$/lib/utils/money";
import { and, desc, eq, inArray, ne, or, sql } from "drizzle-orm";

import { isExpired } from "./share-link";
import { splitBalanceService } from "./split-balance-service";

export const PERSON_SHARE_ROW_LIMIT = 2000;

export const findQuery = db
  .select({ share: P, person: peopleTable })
  .from(P)
  .innerJoin(peopleTable, eq(peopleTable.id, P.personId))
  .where(eq(P.token, p("token")))
  .limit(1)
  .prepare("person_share_find");

export const claimQuery = db.query.settlementClaimsTable
  .findFirst({ where: { id: p("id"), userId: p("userId") } })
  .prepare("person_share_claim");

export const pendingClaimsQuery = db.query.settlementClaimsTable
  .findMany({
    where: { shareId: p("shareId"), status: "pending" },
    columns: { id: true, amount: true, createdAt: true },
    orderBy: { id: "desc" },
  })
  .prepare("person_share_pending_claims");

export const serialize = ({
  passwordHash,
  secret: _secret,
  userId: _userId,
  ...s
}: SelectPersonShare) => ({
  ...s,
  protection: passwordHash ? ("password" as const) : ("open" as const),
  expired: isExpired(s),
});

export const serializeClaim = (c: SelectSettlementClaim) => ({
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

export const listQuery = variants((shape: "all" | "person") =>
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

export const ownerClaimsQuery = variants((shape: "all" | "person") =>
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

export const recordViewQuery = db
  .update(P)
  .set({
    viewCount: sql`${P.viewCount} + 1`,
    lastViewedAt: sql`now()`,
    updatedAt: param<Date>("updatedAt"),
  })
  .where(eq(P.id, p("id")))
  .prepare("person_share_record_view");

export async function entries(share: SelectPersonShare, ownerName: string) {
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
    direction:
      st.direction === "received"
        ? ("you_paid" as const)
        : ("you_received" as const),
    amount: amountOf(st.amount),
    note: st.note,
    status: st.status,
    effect:
      st.status !== "confirmed"
        ? 0
        : st.direction === "received"
          ? -amountOf(st.amount)
          : amountOf(st.amount),
  }));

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
      yourShare: bills.reduce((n, x) => n + x.yourShare, 0),
      youOwe: b.owedToMe,
      owedToYou: b.iOwe,
      youPaid: b.received,
      youReceived: b.paid,
      net: b.net,
    },
  };
}
