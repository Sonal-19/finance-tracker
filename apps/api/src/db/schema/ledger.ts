import { sql } from "drizzle-orm";
import { index, snakeCase, uniqueIndex } from "drizzle-orm/pg-core";

import { agentsTable } from "./agents";
import { chatMessagesTable } from "./chat";
import { txnTypeEnum } from "./enums";
import {
  accountsTable,
  booksTable,
  categoriesTable,
  recurringRulesTable,
} from "./recurring";
import { settlementsTable, splitsTable } from "./splits";
import { usersTable } from "./users";

export type SelectAccount = typeof accountsTable.$inferSelect;

export type SelectBook = typeof booksTable.$inferSelect;

export type InsertCategory = typeof categoriesTable.$inferInsert;

export type SelectCategory = typeof categoriesTable.$inferSelect;

export const eventsTable = snakeCase.table(
  "events",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    name: pg.text().notNull(),
    icon: pg.text().notNull().default("party-popper"),
    color: pg.text().notNull().default("#db2777"),
    startDate: pg.date({ mode: "string" }),
    endDate: pg.date({ mode: "string" }),
    budget: pg.bigint({ mode: "number" }),
    activeSince: pg.timestamp({ withTimezone: true }),
    note: pg.text(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    index("events_user_idx").on(t.userId),
    uniqueIndex("events_user_active_uq")
      .on(t.userId)
      .where(sql`${t.activeSince} is not null`),
  ],
);

export type SelectEvent = typeof eventsTable.$inferSelect;

export const transactionsTable = snakeCase.table(
  "transactions",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    type: txnTypeEnum().notNull(),
    amount: pg.bigint({ mode: "number" }).notNull(),
    categoryId: pg
      .integer()
      .notNull()
      .references(() => categoriesTable.id),
    date: pg.date({ mode: "string" }).notNull(),
    accountId: pg
      .integer()
      .notNull()
      .references(() => accountsTable.id),
    bookId: pg
      .integer()
      .notNull()
      .references(() => booksTable.id),
    eventId: pg
      .integer()
      .references(() => eventsTable.id, { onDelete: "set null" }),
    note: pg.text(),
    originalAmount: pg.bigint({ mode: "number" }),
    originalCurrency: pg.text(),
    fxRate: pg.doublePrecision(),
    splitId: pg
      .integer()
      .references(() => splitsTable.id, { onDelete: "cascade" }),
    sharedSplitId: pg
      .integer()
      .references(() => splitsTable.id, { onDelete: "cascade" }),
    recurringId: pg
      .integer()
      .references(() => recurringRulesTable.id, { onDelete: "set null" }),
    agentId: pg
      .integer()
      .references(() => agentsTable.id, { onDelete: "set null" }),
    clientId: pg.uuid(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: pg
      .timestamp({ withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  }),
  (t) => [
    index("transactions_user_date_idx").on(t.userId, t.date, t.id),
    index("transactions_account_idx").on(t.accountId, t.type, t.amount),
    index("transactions_book_idx").on(t.bookId, t.type, t.amount),
    index("transactions_category_idx").on(t.categoryId, t.date),
    index("transactions_event_idx")
      .on(t.eventId, t.date)
      .where(sql`${t.eventId} is not null`),
    index("transactions_split_idx")
      .on(t.splitId)
      .where(sql`${t.splitId} is not null`),
    index("transactions_shared_split_idx")
      .on(t.sharedSplitId, t.userId)
      .where(sql`${t.sharedSplitId} is not null`),
    uniqueIndex("transactions_client_uq")
      .on(t.userId, t.clientId)
      .where(sql`${t.clientId} is not null`),
    index("transactions_recurring_idx")
      .on(t.recurringId)
      .where(sql`${t.recurringId} is not null`),
    index("transactions_agent_idx")
      .on(t.agentId)
      .where(sql`${t.agentId} is not null`),
  ],
);

export type InsertTransaction = typeof transactionsTable.$inferInsert;

export type SelectTransaction = typeof transactionsTable.$inferSelect;

export const transfersTable = snakeCase.table(
  "transfers",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    fromAccountId: pg
      .integer()
      .notNull()
      .references(() => accountsTable.id),
    toAccountId: pg
      .integer()
      .notNull()
      .references(() => accountsTable.id),
    amount: pg.bigint({ mode: "number" }).notNull(),
    date: pg.date({ mode: "string" }).notNull(),
    note: pg.text(),
    agentId: pg
      .integer()
      .references(() => agentsTable.id, { onDelete: "set null" }),
    clientId: pg.uuid(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    index("transfers_agent_idx")
      .on(t.agentId)
      .where(sql`${t.agentId} is not null`),
    index("transfers_user_date_idx").on(t.userId, t.date, t.id),
    index("transfers_from_account_idx").on(t.fromAccountId, t.amount),
    index("transfers_to_account_idx").on(t.toAccountId, t.amount),
    uniqueIndex("transfers_client_uq")
      .on(t.userId, t.clientId)
      .where(sql`${t.clientId} is not null`),
  ],
);

export const attachmentsTable = snakeCase.table(
  "attachments",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    transactionId: pg
      .integer()
      .references(() => transactionsTable.id, { onDelete: "set null" }),
    settlementId: pg
      .integer()
      .references(() => settlementsTable.id, { onDelete: "set null" }),
    chatMessageId: pg
      .bigint({ mode: "number" })
      .references(() => chatMessagesTable.id, { onDelete: "set null" }),
    splitId: pg
      .integer()
      .references(() => splitsTable.id, { onDelete: "set null" }),
    recurringId: pg
      .integer()
      .references(() => recurringRulesTable.id, { onDelete: "set null" }),
    key: pg.text().notNull().unique(),
    fileName: pg.text().notNull(),
    // Detected from the file's first bytes, never taken from the upload.
    contentType: pg.text().notNull(),
    size: pg.integer().notNull(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    index("attachments_transaction_idx").on(t.transactionId),
    index("attachments_settlement_idx")
      .on(t.settlementId)
      .where(sql`${t.settlementId} is not null`),
    index("attachments_chat_message_idx")
      .on(t.chatMessageId)
      .where(sql`${t.chatMessageId} is not null`),
    index("attachments_split_idx")
      .on(t.splitId)
      .where(sql`${t.splitId} is not null`),
    index("attachments_recurring_idx")
      .on(t.recurringId)
      .where(sql`${t.recurringId} is not null`),
    index("attachments_user_idx").on(t.userId, t.size),
  ],
);

export type SelectAttachment = typeof attachmentsTable.$inferSelect;
