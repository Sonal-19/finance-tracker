import { sql } from "drizzle-orm";
import { index, snakeCase, uniqueIndex } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";
import { accountsTable } from "./accounts.sql";
import { booksTable } from "./books.sql";
import { categoriesTable } from "./categories.sql";
import { txnTypeEnum } from "./enums.sql";
import { eventsTable } from "./events.sql";
import { recurringRulesTable } from "./recurring.sql";
import { splitsTable } from "./splits.sql";

export const transactionsTable = snakeCase.table(
  "transactions",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    type: txnTypeEnum().notNull(),
    /** Always positive. `type` carries the sign. */
    amount: pg.bigint({ mode: "number" }).notNull(),
    categoryId: pg
      .integer()
      .notNull()
      .references(() => categoriesTable.id),
    date: pg.date({ mode: "string" }).notNull(),
    /** Which account (payment method) the money moved in or out of. */
    accountId: pg
      .integer()
      .notNull()
      .references(() => accountsTable.id),
    /** Who it was for: Personal, Family, Office… */
    bookId: pg
      .integer()
      .notNull()
      .references(() => booksTable.id),
    /** Optional occasion this belongs to (festival, trip, wedding…). */
    eventId: pg
      .integer()
      .references(() => eventsTable.id, { onDelete: "set null" }),
    note: pg.text(),
    /** Set when entered in a foreign currency: the amount as typed (cents), its
     * currency, and the rate used. `amount` always holds the INR value. */
    originalAmount: pg.bigint({ mode: "number" }),
    originalCurrency: pg.text(),
    fxRate: pg.doublePrecision(),
    /** Set when this row is the user's own share of a split (managed by the split). */
    splitId: pg
      .integer()
      .references(() => splitsTable.id, { onDelete: "cascade" }),
    /** Set when this row is the tagged user's copy of someone else's split. */
    sharedSplitId: pg
      .integer()
      .references(() => splitsTable.id, { onDelete: "cascade" }),
    recurringId: pg
      .integer()
      .references(() => recurringRulesTable.id, { onDelete: "set null" }),
    /** Id the browser gave this entry when it was made (possibly offline).
     * A retried create with the same id returns the saved row instead of
     * adding a duplicate. */
    clientId: pg.uuid(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: pg
      .timestamp({ withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  }),
  (t) => [
    // The ledger's main path: a user's rows newest first. `id` breaks ties so
    // `order by date desc, id desc limit n` is one backward index scan.
    index("transactions_user_date_idx").on(t.userId, t.date, t.id),
    // `type` + `amount` are in the key so an account's balance is answered
    // from the index alone (index-only scan).
    index("transactions_account_idx").on(t.accountId, t.type, t.amount),
    // Same shape for a book's spent / received totals.
    index("transactions_book_idx").on(t.bookId, t.type, t.amount),
    index("transactions_category_idx").on(t.categoryId, t.date),
    // The rest are sparse, so they only index the rows that have a value.
    // They also keep deletes/cascades on the parent off a full table scan.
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
  ],
);

export type InsertTransaction = typeof transactionsTable.$inferInsert;
export type SelectTransaction = typeof transactionsTable.$inferSelect;
