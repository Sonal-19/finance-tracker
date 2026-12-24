import { db } from "$/db";
import { anyOf, p } from "$/db/prepared";
import { attachmentsTable as A, chatMessagesTable as M } from "$/db/schema";
import { and, eq, isNull, sql } from "drizzle-orm";

export const ownedQuery = db.query.attachmentsTable
  .findFirst({ where: { id: p("id"), userId: p("userId") } })
  .prepare("attachment_owned");

export const listQuery = db.query.attachmentsTable
  .findMany({
    where: { userId: p("userId"), transactionId: p("transactionId") },
    orderBy: { id: "asc" },
  })
  .prepare("attachment_list");

export const splitListQuery = db.query.attachmentsTable
  .findMany({
    where: { userId: p("userId"), splitId: p("splitId") },
    orderBy: { id: "asc" },
  })
  .prepare("attachment_split_list");

export const recurringListQuery = db.query.attachmentsTable
  .findMany({
    where: { userId: p("userId"), recurringId: p("recurringId") },
    orderBy: { id: "asc" },
  })
  .prepare("attachment_recurring_list");

export const ownedSplitQuery = db.query.splitsTable
  .findFirst({
    where: { id: p("id"), userId: p("userId") },
    columns: { id: true },
  })
  .prepare("attachment_owned_split");

export const splitCountQuery = db
  .select({ n: sql<number>`count(*)::int` })
  .from(A)
  .where(eq(A.splitId, p("splitId")))
  .prepare("attachment_split_count");

export const ownedRecurringQuery = db.query.recurringRulesTable
  .findFirst({
    where: { id: p("id"), userId: p("userId") },
    columns: { id: true },
  })
  .prepare("attachment_owned_recurring");

export const recurringCountQuery = db
  .select({ n: sql<number>`count(*)::int` })
  .from(A)
  .where(eq(A.recurringId, p("recurringId")))
  .prepare("attachment_recurring_count");

export const ownedTransactionQuery = db.query.transactionsTable
  .findFirst({
    where: { id: p("id"), userId: p("userId") },
    columns: { id: true },
  })
  .prepare("attachment_owned_transaction");

export const countQuery = db
  .select({ n: sql<number>`count(*)::int` })
  .from(A)
  .where(eq(A.transactionId, p("transactionId")))
  .prepare("attachment_count");

export const ownedSettlementQuery = db.query.settlementsTable
  .findFirst({
    where: { id: p("id"), userId: p("userId") },
    columns: { id: true },
  })
  .prepare("attachment_owned_settlement");

export const settlementCountQuery = db
  .select({ n: sql<number>`count(*)::int` })
  .from(A)
  .where(eq(A.settlementId, p("settlementId")))
  .prepare("attachment_settlement_count");

export const bySettlementsQuery = db
  .select()
  .from(A)
  .where(anyOf(A.settlementId, "ids"))
  .orderBy(A.id)
  .prepare("attachment_by_settlements");

export const usedQuery = db
  .select({ bytes: sql<string>`coalesce(sum(${A.size}), 0)` })
  .from(A)
  .where(eq(A.userId, p("userId")))
  .prepare("attachment_storage_used");

export const ownedKeyQuery = db
  .select({ id: A.id, key: A.key })
  .from(A)
  .where(and(eq(A.id, p("id")), eq(A.userId, p("userId"))))
  .prepare("attachment_owned_key");

export const byTransactionsQuery = db
  .select()
  .from(A)
  .where(anyOf(A.transactionId, "ids"))
  .orderBy(A.id)
  .prepare("attachment_by_transactions");

export const keysQuery = db
  .select({ key: A.key })
  .from(A)
  .where(eq(A.userId, p("userId")))
  .prepare("attachment_keys");

export const orphansQuery = db
  .select({ id: A.id, key: A.key })
  .from(A)
  .where(
    and(
      isNull(A.transactionId),
      isNull(A.settlementId),
      isNull(A.chatMessageId),
      isNull(A.splitId),
      isNull(A.recurringId),
    ),
  )
  .limit(500)
  .prepare("attachment_orphans");

export const chatFileQuery = db
  .select({ file: A, roomId: M.roomId, deletedAt: M.deletedAt })
  .from(A)
  .innerJoin(M, eq(M.id, A.chatMessageId))
  .where(eq(A.id, p("id")))
  .limit(1)
  .prepare("attachment_chat_file");

export const byMessagesQuery = db
  .select()
  .from(A)
  .where(anyOf(A.chatMessageId, "ids"))
  .orderBy(A.id)
  .prepare("attachment_by_messages");

export const ofMessageQuery = db
  .select({ id: A.id, key: A.key })
  .from(A)
  .where(eq(A.chatMessageId, p("messageId")))
  .prepare("attachment_of_message");

export const deleteRowsQuery = db
  .delete(A)
  .where(anyOf(A.id, "ids"))
  .prepare("attachment_delete_rows");
