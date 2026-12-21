import { snakeCase } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";

/**
 * When each user was last in the app ("last seen"). Being online right now
 * is in memory (chat-hub.ts); this row is written when they leave and at
 * most once a minute while they're around.
 */
export const chatPresenceTable = snakeCase.table("chat_presence", (pg) => ({
  userId: pg
    .integer()
    .primaryKey()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  lastSeenAt: pg.timestamp({ withTimezone: true }).notNull(),
}));
