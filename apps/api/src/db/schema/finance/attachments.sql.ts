import { sql } from "drizzle-orm";
import { index, snakeCase } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";
import { chatMessagesTable } from "./chat-messages.sql";
import { recurringRulesTable } from "./recurring.sql";
import { settlementsTable } from "./settlements.sql";
import { splitsTable } from "./splits.sql";
import { transactionsTable } from "./transactions.sql";

/**
 * A bill, receipt or screenshot kept with a transaction, the payment
 * screenshot of a settlement, a photo / PDF sent in a chat, a bill's own
 * file (whoever's share holds it) or a recurring rule's (a lease, a plan);
 * exactly one owner is set at upload. The file itself is
 * in object storage under `key` (`storageService`); this row is who owns it
 * and what it is.
 */
export const attachmentsTable = snakeCase.table(
  "attachments",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    /** Null once the transaction is gone: the row then only waits for
     * `attachmentService.sweepOrphans` to remove its file from storage. */
    transactionId: pg
      .integer()
      .references(() => transactionsTable.id, { onDelete: "set null" }),
    /** Same as `transactionId`: null once the payment is removed. */
    settlementId: pg
      .integer()
      .references(() => settlementsTable.id, { onDelete: "set null" }),
    /** Same as `transactionId`: null once the message row is gone. Deleting
     * the message for everyone removes the file straight away. */
    chatMessageId: pg
      .bigint({ mode: "number" })
      .references(() => chatMessagesTable.id, { onDelete: "set null" }),
    /** A bill's files (not its share rows): null once the bill is gone. */
    splitId: pg
      .integer()
      .references(() => splitsTable.id, { onDelete: "set null" }),
    /** A recurring rule's files: null once the rule is deleted. */
    recurringId: pg
      .integer()
      .references(() => recurringRulesTable.id, { onDelete: "set null" }),
    key: pg.text().notNull().unique(),
    fileName: pg.text().notNull(),
    /** Detected from the file's first bytes, never taken from the upload. */
    contentType: pg.text().notNull(),
    /** Bytes. */
    size: pg.integer().notNull(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    index("attachments_transaction_idx").on(t.transactionId),
    index("attachments_settlement_idx")
      .on(t.settlementId)
      .where(sql`${t.settlementId} is not null`),
    index("attachments_chat_message_idx")
      .on(t.chatMessageId)
      .where(sql`${t.chatMessageId} is not null`),
    index("attachments_split_idx")
      .on(t.splitId)
      .where(sql`${t.splitId} is not null`),
    index("attachments_recurring_idx")
      .on(t.recurringId)
      .where(sql`${t.recurringId} is not null`),
    // `size` is in the key so a user's storage use is an index-only sum.
    index("attachments_user_idx").on(t.userId, t.size),
  ],
);

export type SelectAttachment = typeof attachmentsTable.$inferSelect;
