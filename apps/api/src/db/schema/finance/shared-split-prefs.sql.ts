import { sql } from "drizzle-orm";
import { index, pgEnum, primaryKey, snakeCase } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";
import { categoriesTable } from "./categories.sql";
import { splitsTable } from "./splits.sql";

/** A tagged user's choice for one split: `added` = keep my share as an
 * expense, `skipped` = don't. `awaiting` = they asked to agree first (people.
 * split_mode) and haven't yet, so the bill counts in nobody's balance and
 * isn't an expense; deciding either way is agreeing. No row = it counts, and
 * the expense follows their `tagged_expenses` setting. */
export const sharedSplitDecisions = ["added", "skipped", "awaiting"] as const;
export type SharedSplitDecision = (typeof sharedSplitDecisions)[number];
export const sharedSplitDecisionEnum = pgEnum(
  "shared_split_decision",
  sharedSplitDecisions,
);

export const sharedSplitPrefsTable = snakeCase.table(
  "shared_split_prefs",
  (pg) => ({
    splitId: pg
      .integer()
      .notNull()
      .references(() => splitsTable.id, { onDelete: "cascade" }),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    decision: sharedSplitDecisionEnum().notNull(),
    /** The tagged user's category for their copy, when they picked one;
     * null = matched automatically (see `splitTaggingService.matchCategory`). */
    categoryId: pg
      .integer()
      .references(() => categoriesTable.id, { onDelete: "set null" }),
    decidedAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    primaryKey({ columns: [t.splitId, t.userId] }),
    index("shared_split_prefs_user_idx").on(t.userId),
    index("shared_split_prefs_category_idx")
      .on(t.categoryId)
      .where(sql`${t.categoryId} is not null`),
  ],
);
