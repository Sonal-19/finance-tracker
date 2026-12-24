import { sql } from "drizzle-orm";
import { index, snakeCase, unique, uniqueIndex } from "drizzle-orm/pg-core";

import {
  accountStatusEnum,
  accountTypeEnum,
  bookStatusEnum,
  bookTotalsEnum,
  categoryOriginEnum,
  frequencyEnum,
  notificationKindEnum,
  recurringReminderModeEnum,
  recurringShareStatusEnum,
  recurringStatusEnum,
  reminderCadenceEnum,
  reminderRepeatEnum,
  reminderStatusEnum,
  txnTypeEnum,
} from "./enums";
import { peopleTable } from "./splits";
import { usersTable } from "./users";

export const accountsTable = snakeCase.table(
  "accounts",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    name: pg.text().notNull(),
    type: accountTypeEnum().notNull().default("bank"),
    icon: pg.text().notNull().default("landmark"),
    color: pg.text().notNull().default("#2563eb"),
    openingBalance: pg.bigint({ mode: "number" }).notNull().default(0),
    status: accountStatusEnum().notNull().default("active"),
    archivedAt: pg.timestamp({ withTimezone: true }),
    defaultSince: pg.timestamp({ withTimezone: true }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    unique("accounts_user_name").on(t.userId, t.name),
    uniqueIndex("accounts_user_default_uq")
      .on(t.userId)
      .where(sql`${t.defaultSince} is not null`),
  ],
);

export const booksTable = snakeCase.table(
  "books",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    name: pg.text().notNull(),
    icon: pg.text().notNull().default("book-open"),
    color: pg.text().notNull().default("#7c3aed"),
    note: pg.text(),
    totals: bookTotalsEnum().notNull().default("included"),
    status: bookStatusEnum().notNull().default("active"),
    archivedAt: pg.timestamp({ withTimezone: true }),
    defaultSince: pg.timestamp({ withTimezone: true }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    unique("books_user_name").on(t.userId, t.name),
    uniqueIndex("books_user_default_uq")
      .on(t.userId)
      .where(sql`${t.defaultSince} is not null`),
  ],
);

export const categoriesTable = snakeCase.table(
  "categories",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    name: pg.text().notNull(),
    type: txnTypeEnum().notNull(),
    icon: pg.text().notNull().default("circle"),
    color: pg.text().notNull().default("#64748b"),
    origin: categoryOriginEnum().notNull().default("custom"),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [unique("categories_user_type_name").on(t.userId, t.type, t.name)],
);

export const budgetsTable = snakeCase.table(
  "budgets",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    categoryId: pg
      .integer()
      .notNull()
      .references(() => categoriesTable.id, { onDelete: "cascade" }),
    amount: pg.bigint({ mode: "number" }).notNull(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [unique("budgets_user_category").on(t.userId, t.categoryId)],
);

export type SelectBudget = typeof budgetsTable.$inferSelect;

export const goalsTable = snakeCase.table(
  "goals",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    name: pg.text().notNull(),
    target: pg.bigint({ mode: "number" }).notNull(),
    targetDate: pg.date({ mode: "string" }),
    color: pg.text().notNull().default("#10b981"),
    icon: pg.text().notNull().default("piggy-bank"),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [index("goals_user_idx").on(t.userId)],
);

export type SelectGoal = typeof goalsTable.$inferSelect;

export const goalContributionsTable = snakeCase.table(
  "goal_contributions",
  (pg) => ({
    id: pg.serial().primaryKey(),
    goalId: pg
      .integer()
      .notNull()
      .references(() => goalsTable.id, { onDelete: "cascade" }),
    amount: pg.bigint({ mode: "number" }).notNull(),
    date: pg.date({ mode: "string" }).notNull(),
    note: pg.text(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [index("goal_contributions_goal_idx").on(t.goalId, t.date)],
);

export const recurringRulesTable = snakeCase.table(
  "recurring_rules",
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
    accountId: pg
      .integer()
      .notNull()
      .references(() => accountsTable.id),
    bookId: pg
      .integer()
      .notNull()
      .references(() => booksTable.id),
    note: pg.text(),
    frequency: frequencyEnum().notNull(),
    startDate: pg.date({ mode: "string" }).notNull(),
    endDate: pg.date({ mode: "string" }),
    nextRunDate: pg.date({ mode: "string" }).notNull(),
    status: recurringStatusEnum().notNull().default("active"),
    reminder: recurringReminderModeEnum().notNull().default("default"),
    reminderDaysBefore: pg.integer(),
    reminderTime: pg.text(),
    reminderCadence: reminderCadenceEnum(),
    pausedAt: pg.timestamp({ withTimezone: true }),
    completedAt: pg.timestamp({ withTimezone: true }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: pg
      .timestamp({ withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  }),
  (t) => [
    index("recurring_user_idx").on(t.userId),
    index("recurring_due_idx")
      .on(t.nextRunDate)
      .where(sql`${t.status} = 'active'`),
    index("recurring_category_idx").on(t.categoryId),
    index("recurring_account_idx").on(t.accountId),
    index("recurring_book_idx").on(t.bookId),
  ],
);

export type SelectRecurringRule = typeof recurringRulesTable.$inferSelect;

export const recurringSharesTable = snakeCase.table(
  "recurring_shares",
  (pg) => ({
    id: pg.serial().primaryKey(),
    ruleId: pg
      .integer()
      .notNull()
      .references(() => recurringRulesTable.id, { onDelete: "cascade" }),
    ownerId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    personId: pg
      .integer()
      .notNull()
      .references(() => peopleTable.id, { onDelete: "cascade" }),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    amount: pg.bigint({ mode: "number" }).notNull(),
    status: recurringShareStatusEnum().notNull().default("pending"),
    copyRuleId: pg
      .integer()
      .references(() => recurringRulesTable.id, { onDelete: "set null" }),
    decidedAt: pg.timestamp({ withTimezone: true }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: pg
      .timestamp({ withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  }),
  (t) => [
    uniqueIndex("recurring_shares_rule_person_uq").on(t.ruleId, t.personId),
    index("recurring_shares_owner_idx").on(t.ownerId),
    index("recurring_shares_person_idx").on(t.personId),
    index("recurring_shares_user_idx").on(t.userId),
    uniqueIndex("recurring_shares_copy_uq")
      .on(t.copyRuleId)
      .where(sql`${t.copyRuleId} is not null`),
  ],
);

export type SelectRecurringShare = typeof recurringSharesTable.$inferSelect;

export const remindersTable = snakeCase.table(
  "reminders",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    title: pg.text().notNull(),
    note: pg.text(),
    date: pg.date({ mode: "string" }).notNull(),
    time: pg.text().notNull(),
    repeat: reminderRepeatEnum().notNull().default("once"),
    nextAt: pg.timestamp({ withTimezone: true }).notNull(),
    status: reminderStatusEnum().notNull().default("active"),
    pausedAt: pg.timestamp({ withTimezone: true }),
    doneAt: pg.timestamp({ withTimezone: true }),
    lastSentAt: pg.timestamp({ withTimezone: true }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: pg
      .timestamp({ withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  }),
  (t) => [
    index("reminders_user_idx").on(t.userId),
    index("reminders_due_idx")
      .on(t.nextAt)
      .where(sql`${t.status} = 'active'`),
  ],
);

export type SelectReminder = typeof remindersTable.$inferSelect;

export const notificationsTable = snakeCase.table(
  "notifications",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    kind: notificationKindEnum().notNull(),
    title: pg.text().notNull(),
    body: pg.text().notNull(),
    url: pg.text().notNull().default("/reminders"),
    recurringId: pg
      .integer()
      .references(() => recurringRulesTable.id, { onDelete: "set null" }),
    reminderId: pg
      .integer()
      .references(() => remindersTable.id, { onDelete: "set null" }),
    dedupeKey: pg.text().notNull(),
    readAt: pg.timestamp({ withTimezone: true }),
    dismissedAt: pg.timestamp({ withTimezone: true }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    uniqueIndex("notifications_dedupe_uq").on(t.userId, t.dedupeKey),
    index("notifications_user_created_idx").on(t.userId, t.createdAt),
    index("notifications_unread_idx")
      .on(t.userId)
      .where(sql`${t.readAt} is null`),
    index("notifications_recurring_idx")
      .on(t.recurringId)
      .where(sql`${t.recurringId} is not null`),
    index("notifications_reminder_idx")
      .on(t.reminderId)
      .where(sql`${t.reminderId} is not null`),
  ],
);
