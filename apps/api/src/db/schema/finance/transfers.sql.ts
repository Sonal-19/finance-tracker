import { sql } from "drizzle-orm";
import { index, snakeCase, uniqueIndex } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";
import { accountsTable } from "./accounts.sql";

/** Money moved between two of the user's accounts. Not income or expense. */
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
    /** Browser-made id for safe retries (see transactions.client_id). */
    clientId: pg.uuid(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    index("transfers_user_date_idx").on(t.userId, t.date, t.id),
    // `amount` is in the key so per-account sums are index-only scans.
    index("transfers_from_account_idx").on(t.fromAccountId, t.amount),
    index("transfers_to_account_idx").on(t.toAccountId, t.amount),
    uniqueIndex("transfers_client_uq")
      .on(t.userId, t.clientId)
      .where(sql`${t.clientId} is not null`),
  ],
);
