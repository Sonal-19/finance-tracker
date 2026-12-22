import { sql } from "drizzle-orm";
import { pgEnum, snakeCase, uniqueIndex } from "drizzle-orm/pg-core";

/** `admin` unlocks the system-config page (see `protectedAdmin`). Promote
 * a user with `bun run --cwd apps/api db:make-admin <email>`. */
export const userRoles = ["user", "admin"] as const;
export type UserRole = (typeof userRoles)[number];
export const userRoleEnum = pgEnum("user_role", userRoles);

/** What happens when someone tags this user on a split: `manual` = it waits
 * under "Shared with me", `auto` = their share is booked as an expense. */
export const taggedExpenseModes = ["manual", "auto"] as const;
export type TaggedExpenseMode = (typeof taggedExpenseModes)[number];
export const taggedExpenseModeEnum = pgEnum(
  "tagged_expense_mode",
  taggedExpenseModes,
);

/** `suspended` = an admin blocked the account: it can't sign in and its
 * sessions are revoked. `suspended_at` says when. */
export const userStatuses = ["active", "suspended"] as const;
export type UserStatus = (typeof userStatuses)[number];
export const userStatusEnum = pgEnum("user_status", userStatuses);

export const usersTable = snakeCase.table(
  "users",
  (pg) => ({
    id: pg.serial().primaryKey(),
    name: pg.text().notNull(),
    email: pg.text().notNull().unique(),
    /** Lowercase `[a-z0-9_]{3,20}`; the handle others tag on splits. Kept in
     * memory by `usernameService` for fast availability checks. */
    username: pg.text().notNull().unique(),
    usernameChangedAt: pg.timestamp({
      withTimezone: true,
    }),
    taggedExpenses: taggedExpenseModeEnum().notNull().default("manual"),
    /** Null = signed up with Apple or Google and never set a password. */
    passwordHash: pg.text(),
    role: userRoleEnum().notNull().default("user"),
    /** Set on the one master admin (an admin who alone changes roles and
     * grants admin permissions); null for everyone else. */
    masterSince: pg.timestamp({ withTimezone: true }),
    status: userStatusEnum().notNull().default("active"),
    suspendedAt: pg.timestamp({ withTimezone: true }),
    /** The user's UPI ID (e.g. name@okbank), shown to people they split
     * with so they can be paid straight from a UPI app; null = not set. */
    upiId: pg.text(),
    /** Overall monthly spending budget; null = not set. */
    monthlyBudget: pg.bigint({ mode: "number" }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: pg
      .timestamp({ withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  }),
  (t) => [
    // At most one master: every non-null row indexes the same `true`.
    uniqueIndex("users_one_master_uq")
      .on(sql`(${t.masterSince} is not null)`)
      .where(sql`${t.masterSince} is not null`),
  ],
);

export type InsertUser = typeof usersTable.$inferInsert;
export type SelectUser = typeof usersTable.$inferSelect;
