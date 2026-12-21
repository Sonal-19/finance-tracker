import { sql } from "drizzle-orm";
import { index, pgEnum, snakeCase, uniqueIndex } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";
import { accountsTable } from "./accounts.sql";
import { booksTable } from "./books.sql";
import { categoriesTable } from "./categories.sql";
import { eventsTable } from "./events.sql";
import { peopleTable } from "./people.sql";
import { splitGroupsTable } from "./split-groups.sql";

export const splitMethods = ["equal", "exact", "percent", "shares"] as const;
export type SplitMethod = (typeof splitMethods)[number];
export const splitMethodEnum = pgEnum("split_method", splitMethods);

/** Whether the user's own share is booked as a debit transaction. */
export const ownShareModes = ["recorded", "skipped"] as const;
export type OwnShareMode = (typeof ownShareModes)[number];
export const ownShareModeEnum = pgEnum("own_share_mode", ownShareModes);

/** One shared bill. `paidByPersonId` null = the user paid. */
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
    /** Category for the user's own share (recorded as a debit transaction). */
    categoryId: pg
      .integer()
      .references(() => categoriesTable.id, { onDelete: "set null" }),
    ownShare: ownShareModeEnum().notNull().default("recorded"),
    /** Account your share is recorded against (null = default account). */
    accountId: pg
      .integer()
      .references(() => accountsTable.id, { onDelete: "set null" }),
    eventId: pg
      .integer()
      .references(() => eventsTable.id, { onDelete: "set null" }),
    /** Book your share is recorded in (null = default book). */
    bookId: pg
      .integer()
      .references(() => booksTable.id, { onDelete: "set null" }),
    note: pg.text(),
    /** Browser-made id for safe retries (see transactions.client_id). */
    clientId: pg.uuid(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    /** Compared with an offline edit's base to spot changes from elsewhere. */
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
