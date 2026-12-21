import { index, primaryKey, snakeCase } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";
import { chatMessagesTable } from "./chat-messages.sql";

/** "Delete for me": a member hiding one message from their own view. The
 * message stays for everyone else (and a split / payment card hidden here
 * still counts in balances: hiding never touches money). */
export const chatMessageHidesTable = snakeCase.table(
  "chat_message_hides",
  (pg) => ({
    messageId: pg
      .bigint({ mode: "number" })
      .notNull()
      .references(() => chatMessagesTable.id, { onDelete: "cascade" }),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    hiddenAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    primaryKey({ columns: [t.messageId, t.userId] }),
    index("chat_message_hides_user_idx").on(t.userId),
  ],
);
