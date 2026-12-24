import { db } from "$/db";
import { anyOf, clientColumns, p } from "$/db/prepared";
import {
  peopleTable as P,
  settlementClaimsTable,
  settlementsTable,
  sharedSplitPrefsTable,
  splitDisputesTable,
  splitGroupsTable,
  splitSharesTable,
  splitsTable,
  usersTable,
} from "$/db/schema";
import { and, desc, eq, inArray, or, sql } from "drizzle-orm";

export const splitIdsOf = (personId: number) =>
  db
    .select({ id: splitSharesTable.splitId })
    .from(splitSharesTable)
    .where(eq(splitSharesTable.personId, personId));

export const listQuery = db
  .select({ person: P, username: usersTable.username })
  .from(P)
  .leftJoin(usersTable, eq(usersTable.id, P.linkedUserId))
  .where(eq(P.userId, p("userId")))
  .orderBy(P.name)
  .prepare("people_list");

export const pendingClaimsQuery = db
  .select({
    personId: settlementClaimsTable.personId,
    count: sql<number>`count(*)::int`,
  })
  .from(settlementClaimsTable)
  .where(
    and(
      eq(settlementClaimsTable.userId, p("userId")),
      eq(settlementClaimsTable.status, "pending"),
    ),
  )
  .groupBy(settlementClaimsTable.personId)
  .prepare("people_pending_claims");

export const toConfirmQuery = db
  .select({
    byUserId: settlementsTable.userId,
    count: sql<number>`count(*)::int`,
  })
  .from(settlementsTable)
  .innerJoin(P, eq(P.id, settlementsTable.personId))
  .where(
    and(
      eq(P.linkedUserId, p("userId")),
      eq(settlementsTable.status, "pending"),
    ),
  )
  .groupBy(settlementsTable.userId)
  .prepare("people_to_confirm");

export const settlementsQuery = db
  .select(clientColumns(settlementsTable))
  .from(settlementsTable)
  .where(
    and(
      eq(settlementsTable.userId, p("userId")),
      eq(settlementsTable.personId, p("personId")),
    ),
  )
  .orderBy(desc(settlementsTable.date), desc(settlementsTable.id))
  .prepare("people_settlements");

export const usernameQuery = db.query.usersTable
  .findFirst({
    where: { id: p("id") },
    columns: { name: true, username: true },
  })
  .prepare("people_username");

export const byLinkedUserQuery = db.query.peopleTable
  .findFirst({
    where: { userId: p("userId"), linkedUserId: p("linkedUserId") },
  })
  .prepare("people_by_linked_user");

export const themQuery = db
  .select({ id: P.id, ownerName: usersTable.name })
  .from(P)
  .innerJoin(usersTable, eq(usersTable.id, P.userId))
  .where(and(eq(P.userId, p("otherId")), eq(P.linkedUserId, p("userId"))))
  .limit(1)
  .prepare("people_counterpart");

export const ownedQuery = db
  .select()
  .from(P)
  .where(and(eq(P.userId, p("userId")), anyOf(P.id, "ids")))
  .prepare("people_owned");

const billsOf = (ownerId: ReturnType<typeof p>) =>
  and(
    eq(splitsTable.userId, ownerId),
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
  );

export const personSplitsQuery = db
  .select()
  .from(splitsTable)
  .where(billsOf(p("userId")))
  .orderBy(desc(splitsTable.date), desc(splitsTable.id))
  .prepare("people_person_splits");

export const theirSplitsQuery = db
  .select({
    split: splitsTable,
    group: { name: splitGroupsTable.name },
    payerName: P.name,
    choice: sharedSplitPrefsTable.decision,
    dispute: splitDisputesTable.status,
  })
  .from(splitsTable)
  .leftJoin(splitGroupsTable, eq(splitGroupsTable.id, splitsTable.groupId))
  .leftJoin(P, eq(P.id, splitsTable.paidByPersonId))
  .leftJoin(
    sharedSplitPrefsTable,
    and(
      eq(sharedSplitPrefsTable.splitId, splitsTable.id),
      eq(sharedSplitPrefsTable.userId, p("userId")),
    ),
  )
  .leftJoin(
    splitDisputesTable,
    and(
      eq(splitDisputesTable.splitId, splitsTable.id),
      eq(splitDisputesTable.userId, p("userId")),
    ),
  )
  .where(billsOf(p("otherId")))
  .prepare("people_their_splits");

export const theirSharesQuery = db
  .select({
    splitId: splitSharesTable.splitId,
    personId: splitSharesTable.personId,
    amount: splitSharesTable.amount,
  })
  .from(splitSharesTable)
  .innerJoin(splitsTable, eq(splitsTable.id, splitSharesTable.splitId))
  .where(
    and(
      eq(splitsTable.userId, p("otherId")),
      or(
        sql`${splitSharesTable.personId} is null`,
        eq(splitSharesTable.personId, p("personId")),
      ),
    ),
  )
  .prepare("people_their_shares");

export const theirSettlementsQuery = db
  .select({
    id: settlementsTable.id,
    direction: settlementsTable.direction,
    amount: settlementsTable.amount,
    date: settlementsTable.date,
    note: settlementsTable.note,
    status: settlementsTable.status,
    decidedAt: settlementsTable.decidedAt,
  })
  .from(settlementsTable)
  .where(
    and(
      eq(settlementsTable.userId, p("otherId")),
      eq(settlementsTable.personId, p("personId")),
    ),
  )
  .prepare("people_their_settlements");
