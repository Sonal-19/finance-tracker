import { index, snakeCase } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";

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
