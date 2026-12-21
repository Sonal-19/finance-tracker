import { index, snakeCase } from "drizzle-orm/pg-core";

import { goalsTable } from "./goals.sql";

/** Money put toward (positive) or taken out of (negative) a goal. */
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
