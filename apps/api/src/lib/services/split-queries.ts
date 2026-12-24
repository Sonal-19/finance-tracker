import { db } from "$/db";
import { anyOf, p, variants } from "$/db/prepared";
import {
  categoriesTable,
  peopleTable,
  sharedSplitPrefsTable,
  splitDisputesTable,
  splitGroupsTable,
  splitSharesTable as SS,
  splitsTable as S,
  usersTable,
} from "$/db/schema";
import { and, desc, eq } from "drizzle-orm";

export const getQuery = db.query.splitsTable
  .findFirst({ where: { id: p("id"), userId: p("userId") } })
  .prepare("split_get");

export const byClientIdQuery = db.query.splitsTable
  .findFirst({ where: { userId: p("userId"), clientId: p("clientId") } })
  .prepare("split_by_client_id");

export const sourceTxnQuery = db.query.transactionsTable
  .findFirst({ where: { id: p("id"), userId: p("userId") } })
  .prepare("split_source_txn");

export const listQuery = variants((shape: "all" | "group") =>
  db
    .select()
    .from(S)
    .where(
      and(
        eq(S.userId, p("userId")),
        shape === "group" ? eq(S.groupId, p("groupId")) : undefined,
      ),
    )
    .orderBy(desc(S.date), desc(S.id))
    .limit(p("limit"))
    .prepare(`split_list_${shape}`),
);

export const sharesQuery = db
  .select({
    splitId: SS.splitId,
    personId: SS.personId,
    amount: SS.amount,
    value: SS.value,
    name: peopleTable.name,
  })
  .from(SS)
  .leftJoin(peopleTable, eq(peopleTable.id, SS.personId))
  .where(anyOf(SS.splitId, "ids"))
  .orderBy(SS.id)
  .prepare("split_shares");

export const groupsQuery = db
  .select()
  .from(splitGroupsTable)
  .where(anyOf(splitGroupsTable.id, "ids"))
  .prepare("split_groups_by_ids");

export const categoriesQuery = db
  .select()
  .from(categoriesTable)
  .where(anyOf(categoriesTable.id, "ids"))
  .prepare("split_categories_by_ids");

export const openDisputesQuery = db
  .select({
    splitId: splitDisputesTable.splitId,
    userId: splitDisputesTable.userId,
    name: usersTable.name,
    reason: splitDisputesTable.reason,
  })
  .from(splitDisputesTable)
  .innerJoin(usersTable, eq(usersTable.id, splitDisputesTable.userId))
  .where(
    and(
      anyOf(splitDisputesTable.splitId, "ids"),
      eq(splitDisputesTable.status, "open"),
    ),
  )
  .prepare("split_open_disputes");

export const awaitingQuery = db
  .select({
    splitId: sharedSplitPrefsTable.splitId,
    userId: sharedSplitPrefsTable.userId,
    name: peopleTable.name,
  })
  .from(sharedSplitPrefsTable)
  .innerJoin(SS, eq(SS.splitId, sharedSplitPrefsTable.splitId))
  .innerJoin(
    peopleTable,
    and(
      eq(peopleTable.id, SS.personId),
      eq(peopleTable.linkedUserId, sharedSplitPrefsTable.userId),
    ),
  )
  .where(
    and(
      anyOf(sharedSplitPrefsTable.splitId, "ids"),
      eq(sharedSplitPrefsTable.decision, "awaiting"),
    ),
  )
  .prepare("split_awaiting");
