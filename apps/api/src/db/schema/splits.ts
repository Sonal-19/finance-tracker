import { sql } from "drizzle-orm";
import {
  index,
  primaryKey,
  snakeCase,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { agentsTable } from "./agents";
import {
  disputeStatusEnum,
  ownShareModeEnum,
  relationEnum,
  settlementDirectionEnum,
  settlementStatusEnum,
  sharedSplitDecisionEnum,
  splitMethodEnum,
  splitModeEnum,
} from "./enums";
import { eventsTable } from "./ledger";
import { accountsTable, booksTable, categoriesTable } from "./recurring";
import { usersTable } from "./users";

export const peopleTable = snakeCase.table(
  "people",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    name: pg.text().notNull(),
    phone: pg.text(),
    email: pg.text(),
    relation: relationEnum().notNull().default("friend"),
    linkedUserId: pg
      .integer()
      .references(() => usersTable.id, { onDelete: "set null" }),
    // null = never chosen: bills count at once, the expense follows the user's `tagged_expenses`.
    splitMode: splitModeEnum(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    index("people_user_idx").on(t.userId),
    unique("people_user_linked_unique").on(t.userId, t.linkedUserId),
    index("people_linked_user_idx")
      .on(t.linkedUserId)
      .where(sql`${t.linkedUserId} is not null`),
  ],
);

export type SelectPerson = typeof peopleTable.$inferSelect;

export const splitGroupsTable = snakeCase.table(
  "split_groups",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    name: pg.text().notNull(),
    icon: pg.text().notNull().default("users"),
    color: pg.text().notNull().default("#0d9488"),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [index("split_groups_user_idx").on(t.userId)],
);

export const splitGroupMembersTable = snakeCase.table(
  "split_group_members",
  (pg) => ({
    groupId: pg
      .integer()
      .notNull()
      .references(() => splitGroupsTable.id, { onDelete: "cascade" }),
    personId: pg
      .integer()
      .notNull()
      .references(() => peopleTable.id, { onDelete: "cascade" }),
  }),
  (t) => [
    primaryKey({ columns: [t.groupId, t.personId] }),
    index("split_group_members_person_idx").on(t.personId),
  ],
);

export const splitsTable = snakeCase.table(
  "splits",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    groupId: pg
      .integer()
      .references(() => splitGroupsTable.id, { onDelete: "set null" }),
    description: pg.text().notNull(),
    total: pg.bigint({ mode: "number" }).notNull(),
    date: pg.date({ mode: "string" }).notNull(),
    paidByPersonId: pg
      .integer()
      .references(() => peopleTable.id, { onDelete: "restrict" }),
    method: splitMethodEnum().notNull().default("equal"),
    categoryId: pg
      .integer()
      .references(() => categoriesTable.id, { onDelete: "set null" }),
    ownShare: ownShareModeEnum().notNull().default("recorded"),
    accountId: pg
      .integer()
      .references(() => accountsTable.id, { onDelete: "set null" }),
    eventId: pg
      .integer()
      .references(() => eventsTable.id, { onDelete: "set null" }),
    bookId: pg
      .integer()
      .references(() => booksTable.id, { onDelete: "set null" }),
    note: pg.text(),
    clientId: pg.uuid(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: pg
      .timestamp({ withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  }),
  (t) => [
    index("splits_user_date_idx").on(t.userId, t.date, t.id),
    index("splits_book_idx")
      .on(t.bookId)
      .where(sql`${t.bookId} is not null`),
    index("splits_group_idx")
      .on(t.groupId)
      .where(sql`${t.groupId} is not null`),
    uniqueIndex("splits_client_uq")
      .on(t.userId, t.clientId)
      .where(sql`${t.clientId} is not null`),
    index("splits_paid_by_idx")
      .on(t.paidByPersonId)
      .where(sql`${t.paidByPersonId} is not null`),
  ],
);

export type SelectSplit = typeof splitsTable.$inferSelect;

export const splitSharesTable = snakeCase.table(
  "split_shares",
  (pg) => ({
    id: pg.serial().primaryKey(),
    splitId: pg
      .integer()
      .notNull()
      .references(() => splitsTable.id, { onDelete: "cascade" }),
    personId: pg
      .integer()
      .references(() => peopleTable.id, { onDelete: "restrict" }),
    amount: pg.bigint({ mode: "number" }).notNull(),
    value: pg.doublePrecision(),
  }),
  (t) => [
    index("split_shares_split_idx").on(t.splitId),
    index("split_shares_person_idx")
      .on(t.personId)
      .where(sql`${t.personId} is not null`),
  ],
);

export const splitDisputesTable = snakeCase.table(
  "split_disputes",
  (pg) => ({
    splitId: pg
      .integer()
      .notNull()
      .references(() => splitsTable.id, { onDelete: "cascade" }),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    status: disputeStatusEnum().notNull().default("open"),
    reason: pg.text().notNull(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    decidedAt: pg.timestamp({ withTimezone: true }),
  }),
  (t) => [
    primaryKey({ columns: [t.splitId, t.userId] }),
    index("split_disputes_user_idx").on(t.userId),
  ],
);

export const sharedSplitPrefsTable = snakeCase.table(
  "shared_split_prefs",
  (pg) => ({
    splitId: pg
      .integer()
      .notNull()
      .references(() => splitsTable.id, { onDelete: "cascade" }),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    decision: sharedSplitDecisionEnum().notNull(),
    categoryId: pg
      .integer()
      .references(() => categoriesTable.id, { onDelete: "set null" }),
    decidedAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    primaryKey({ columns: [t.splitId, t.userId] }),
    index("shared_split_prefs_user_idx").on(t.userId),
    index("shared_split_prefs_category_idx")
      .on(t.categoryId)
      .where(sql`${t.categoryId} is not null`),
  ],
);

export const sharedCategoryRulesTable = snakeCase.table(
  "shared_category_rules",
  (pg) => ({
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    sourceCategoryId: pg
      .integer()
      .notNull()
      .references(() => categoriesTable.id, { onDelete: "cascade" }),
    categoryId: pg
      .integer()
      .notNull()
      .references(() => categoriesTable.id, { onDelete: "cascade" }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    primaryKey({ columns: [t.userId, t.sourceCategoryId] }),
    index("shared_category_rules_source_idx").on(t.sourceCategoryId),
    index("shared_category_rules_category_idx").on(t.categoryId),
  ],
);

export const settlementsTable = snakeCase.table(
  "settlements",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    personId: pg
      .integer()
      .notNull()
      .references(() => peopleTable.id, { onDelete: "restrict" }),
    groupId: pg
      .integer()
      .references(() => splitGroupsTable.id, { onDelete: "set null" }),
    direction: settlementDirectionEnum().notNull(),
    amount: pg.bigint({ mode: "number" }).notNull(),
    date: pg.date({ mode: "string" }).notNull(),
    note: pg.text(),
    status: settlementStatusEnum().notNull().default("confirmed"),
    decidedAt: pg.timestamp({ withTimezone: true }),
    agentId: pg
      .integer()
      .references(() => agentsTable.id, { onDelete: "set null" }),
    clientId: pg.uuid(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    index("settlements_agent_idx")
      .on(t.agentId)
      .where(sql`${t.agentId} is not null`),
    index("settlements_user_person_idx").on(t.userId, t.personId),
    index("settlements_person_idx").on(t.personId),
    uniqueIndex("settlements_client_uq")
      .on(t.userId, t.clientId)
      .where(sql`${t.clientId} is not null`),
  ],
);
