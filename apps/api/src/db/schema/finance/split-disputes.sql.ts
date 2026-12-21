import { index, pgEnum, primaryKey, snakeCase } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";
import { splitsTable } from "./splits.sql";

/**
 * A tagged user saying their share of someone's split is wrong. No row =
 * `expected` (they agree, the default). `open` until the split's owner
 * resolves it or the user withdraws it; `decided_at` says when that was.
 */
export const disputeStatuses = ["open", "resolved", "withdrawn"] as const;
export type DisputeStatus = (typeof disputeStatuses)[number];
export const disputeStatusEnum = pgEnum("dispute_status", disputeStatuses);

export const splitDisputesTable = snakeCase.table(
  "split_disputes",
  (pg) => ({
    splitId: pg
      .integer()
      .notNull()
      .references(() => splitsTable.id, { onDelete: "cascade" }),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    status: disputeStatusEnum().notNull().default("open"),
    reason: pg.text().notNull(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    decidedAt: pg.timestamp({ withTimezone: true }),
  }),
  (t) => [
    primaryKey({ columns: [t.splitId, t.userId] }),
    index("split_disputes_user_idx").on(t.userId),
  ],
);
