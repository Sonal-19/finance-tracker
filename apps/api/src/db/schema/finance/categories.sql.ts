import { pgEnum, snakeCase, unique } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";
import { txnTypeEnum } from "./enums.sql";

/** `system` = seeded for every new user, `custom` = added by the user. */
export const categoryOrigins = ["system", "custom"] as const;
export type CategoryOrigin = (typeof categoryOrigins)[number];
export const categoryOriginEnum = pgEnum("category_origin", categoryOrigins);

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
    /** lucide icon name, e.g. "shopping-cart" */
    icon: pg.text().notNull().default("circle"),
    color: pg.text().notNull().default("#64748b"),
    origin: categoryOriginEnum().notNull().default("custom"),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [unique("categories_user_type_name").on(t.userId, t.type, t.name)],
);

export type InsertCategory = typeof categoriesTable.$inferInsert;
export type SelectCategory = typeof categoriesTable.$inferSelect;
