import { index, primaryKey, snakeCase } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";
import { categoriesTable } from "./categories.sql";

/**
 * Where a tagged user wants their copy of someone else's split to go:
 * "their `sourceCategoryId` is my `categoryId`". Saved when they pick a
 * category and ask for it to be remembered; used before name matching.
 */
export const sharedCategoryRulesTable = snakeCase.table(
  "shared_category_rules",
  (pg) => ({
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    /** The split owner's category (identifies the owner too). */
    sourceCategoryId: pg
      .integer()
      .notNull()
      .references(() => categoriesTable.id, { onDelete: "cascade" }),
    /** The tagged user's own debit category. */
    categoryId: pg
      .integer()
      .notNull()
      .references(() => categoriesTable.id, { onDelete: "cascade" }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    primaryKey({ columns: [t.userId, t.sourceCategoryId] }),
    index("shared_category_rules_source_idx").on(t.sourceCategoryId),
    index("shared_category_rules_category_idx").on(t.categoryId),
  ],
);
