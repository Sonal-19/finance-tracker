import { db } from "$/db";
import { anyOf, p } from "$/db/prepared";
import {
  categoriesTable as C,
  peopleTable,
  sharedSplitPrefsTable as PREFS,
  splitDisputesTable,
  splitSharesTable,
  splitsTable,
  transactionsTable as T,
  userBlocksTable,
  usersTable,
} from "$/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

const source = alias(C, "source_category");

const mine = alias(C, "copy_category");

export const sharedWithQuery = db
  .select({
    id: splitsTable.id,
    description: splitsTable.description,
    date: splitsTable.date,
    total: splitsTable.total,
    myShare: splitSharesTable.amount,
    ownerId: usersTable.id,
    ownerName: usersTable.name,
    ownerUsername: usersTable.username,
    dispute: splitDisputesTable.status,
    choice: PREFS.decision,
    copyId: T.id,
    picked: PREFS.categoryId,
    sourceCategory: {
      id: source.id,
      name: source.name,
      icon: source.icon,
      color: source.color,
    },
    category: {
      id: mine.id,
      name: mine.name,
      icon: mine.icon,
      color: mine.color,
    },
  })
  .from(splitSharesTable)
  .innerJoin(peopleTable, eq(peopleTable.id, splitSharesTable.personId))
  .innerJoin(splitsTable, eq(splitsTable.id, splitSharesTable.splitId))
  .innerJoin(usersTable, eq(usersTable.id, splitsTable.userId))
  .leftJoin(source, eq(source.id, splitsTable.categoryId))
  .leftJoin(
    T,
    and(eq(T.sharedSplitId, splitsTable.id), eq(T.userId, p("userId"))),
  )
  .leftJoin(mine, eq(mine.id, T.categoryId))
  .leftJoin(
    splitDisputesTable,
    and(
      eq(splitDisputesTable.splitId, splitsTable.id),
      eq(splitDisputesTable.userId, p("userId")),
    ),
  )
  .leftJoin(
    PREFS,
    and(eq(PREFS.splitId, splitsTable.id), eq(PREFS.userId, p("userId"))),
  )
  .where(eq(peopleTable.linkedUserId, p("userId")))
  .orderBy(desc(splitsTable.date), desc(splitsTable.id))
  .prepare("tagging_shared_with");

export const blockedByQuery = db
  .select({ id: userBlocksTable.userId })
  .from(userBlocksTable)
  .where(
    and(
      eq(userBlocksTable.blockedUserId, p("ownerId")),
      anyOf(userBlocksTable.userId, "ids"),
    ),
  )
  .prepare("tagging_blocked_by");

export const taggedSplitQuery = db
  .select({
    id: splitsTable.id,
    userId: splitsTable.userId,
    description: splitsTable.description,
    date: splitsTable.date,
    categoryId: splitsTable.categoryId,
    groupId: splitsTable.groupId,
    myShare: splitSharesTable.amount,
  })
  .from(splitsTable)
  .innerJoin(splitSharesTable, eq(splitSharesTable.splitId, splitsTable.id))
  .innerJoin(peopleTable, eq(peopleTable.id, splitSharesTable.personId))
  .where(
    and(eq(splitsTable.id, p("id")), eq(peopleTable.linkedUserId, p("userId"))),
  )
  .limit(1)
  .prepare("tagging_split");
