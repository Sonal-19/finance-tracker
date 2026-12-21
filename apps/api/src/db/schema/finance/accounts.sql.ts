import { sql } from "drizzle-orm";
import { pgEnum, snakeCase, unique, uniqueIndex } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";

/** Where money lives. Payment method (UPI, card…) is *how* it was paid. */
export const accountTypes = [
  "bank",
  "cash",
  "credit_card",
  "wallet",
  "other",
] as const;
export type AccountType = (typeof accountTypes)[number];
export const accountTypeEnum = pgEnum("account_type", accountTypes);

/** Archived accounts keep their history but can't take new entries. */
export const accountStatuses = ["active", "archived"] as const;
export type AccountStatus = (typeof accountStatuses)[number];
export const accountStatusEnum = pgEnum("account_status", accountStatuses);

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
    /** Balance before the first tracked transaction (may be negative for cards). */
    openingBalance: pg.bigint({ mode: "number" }).notNull().default(0),
    status: accountStatusEnum().notNull().default("active"),
    /** When `status` became `archived`; null while active. */
    archivedAt: pg.timestamp({ withTimezone: true }),
    /** Set on the user's one default account (when it was chosen), else null. */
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

export type SelectAccount = typeof accountsTable.$inferSelect;
