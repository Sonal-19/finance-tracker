import { index, primaryKey, snakeCase } from "drizzle-orm/pg-core";

import { usersTable } from "./users.sql";

/** `userId` won't let `blockedUserId` tag them on splits. */
export const userBlocksTable = snakeCase.table(
  "user_blocks",
  (pg) => ({
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    blockedUserId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    primaryKey({ columns: [t.userId, t.blockedUserId] }),
    index("user_blocks_blocked_idx").on(t.blockedUserId),
  ],
);
