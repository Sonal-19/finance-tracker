import { index, snakeCase } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";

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
