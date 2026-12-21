import { index, primaryKey, snakeCase } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";
import { chatRoomsTable } from "./chat-rooms.sql";

/** Up to which message each member has read a room (unread counts), and up
 * to which one has reached one of their devices (`delivered_id`, the grey
 * double tick; the read id counts as delivered too). */
export const chatReadsTable = snakeCase.table(
  "chat_reads",
  (pg) => ({
    roomId: pg
      .integer()
      .notNull()
      .references(() => chatRoomsTable.id, { onDelete: "cascade" }),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    lastReadId: pg.bigint({ mode: "number" }).notNull(),
    deliveredId: pg.bigint({ mode: "number" }).notNull().default(0),
    readAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    primaryKey({ columns: [t.roomId, t.userId] }),
    index("chat_reads_user_idx").on(t.userId),
  ],
);
