import { sql } from "drizzle-orm";
import { index, snakeCase, uniqueIndex } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";

/**
 * An occasion that groups spending across categories (festival visit,
 * wedding, trip). At most one event per user has `activeSince` set: while
 * it does, new transactions default to it.
 */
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
    /** Optional spending budget. */
    budget: pg.bigint({ mode: "number" }),
    /** When this became the active event; null = not active. */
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
