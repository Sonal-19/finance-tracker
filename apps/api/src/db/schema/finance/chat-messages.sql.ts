import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  index,
  pgEnum,
  snakeCase,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import type { BillChange } from "../../../lib/utils/bill-changes";
import { usersTable } from "../users/users.sql";
import { chatRoomsTable } from "./chat-rooms.sql";
import { settlementsTable, type SettlementStatus } from "./settlements.sql";
import { splitsTable } from "./splits.sql";

/** `text` = typed by a member, `attachment` = a photo or PDF a member sent
 * (the file is the `attachments` row with this `chat_message_id`); the
 * others are cards the app posts for a split, a payment, a dispute step or
 * a note (`system`). */
export const chatMessageKinds = [
  "text",
  "attachment",
  "split",
  "settlement",
  "dispute",
  "system",
] as const;
export type ChatMessageKind = (typeof chatMessageKinds)[number];
export const chatMessageKindEnum = pgEnum(
  "chat_message_kind",
  chatMessageKinds,
);

/** What a card needs when the row it points to has gone (names, amounts). */
export type ChatMeta = {
  /** split cards: created / updated / deleted */
  action?: "created" | "updated" | "deleted";
  description?: string;
  total?: number;
  /** split cards, action `updated`: what the edit changed, old → new. */
  changes?: BillChange[];
  amount?: number;
  /** settlement cards: who paid whom (user id null = not on the app). */
  from?: { userId: number | null; name: string };
  to?: { userId: number | null; name: string };
  /** dispute cards */
  step?: "opened" | "resolved" | "withdrawn";
  reason?: string;
  /** settlement cards: kept in step with the payment (missing = confirmed). */
  status?: SettlementStatus;
  /** settlement cards: the payment was deleted afterwards (it no longer
   * counts; the card stays so the history makes sense). */
  removed?: boolean;
  /** attachment messages: what was sent, kept for previews and pushes
   * (and for the placeholder once the file is gone). */
  file?: { name: string; type: string; size: number };
};

export const chatMessagesTable = snakeCase.table(
  "chat_messages",
  (pg) => ({
    id: pg.bigserial({ mode: "number" }).primaryKey(),
    roomId: pg
      .integer()
      .notNull()
      .references(() => chatRoomsTable.id, { onDelete: "cascade" }),
    /** null = posted by the app (a split card etc. made by nobody in particular). */
    senderId: pg
      .integer()
      .references(() => usersTable.id, { onDelete: "set null" }),
    kind: chatMessageKindEnum().notNull().default("text"),
    body: pg.text().notNull().default(""),
    splitId: pg
      .integer()
      .references(() => splitsTable.id, { onDelete: "set null" }),
    settlementId: pg
      .integer()
      .references(() => settlementsTable.id, { onDelete: "set null" }),
    meta: pg.jsonb().$type<ChatMeta>().notNull().default({}),
    /** The message this one replies to (swipe to reply), same room only.
     * Kept when the original is deleted for everyone (the quote then says
     * so); cleared only if the row itself goes. */
    replyToId: pg
      .bigint({ mode: "number" })
      .references((): AnyPgColumn => chatMessagesTable.id, {
        onDelete: "set null",
      }),
    /** Browser-made id, so a resent message is never saved twice. */
    clientId: pg.uuid(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    /** Set when the sender deletes it (body is cleared). */
    deletedAt: pg.timestamp({ withTimezone: true }),
  }),
  (t) => [
    index("chat_messages_room_idx").on(t.roomId, t.createdAt, t.id),
    uniqueIndex("chat_messages_client_uq")
      .on(t.senderId, t.clientId)
      .where(sql`${t.clientId} is not null`),
    index("chat_messages_sender_idx")
      .on(t.senderId)
      .where(sql`${t.senderId} is not null`),
    index("chat_messages_split_idx")
      .on(t.splitId)
      .where(sql`${t.splitId} is not null`),
    index("chat_messages_settlement_idx")
      .on(t.settlementId)
      .where(sql`${t.settlementId} is not null`),
    index("chat_messages_reply_to_idx")
      .on(t.replyToId)
      .where(sql`${t.replyToId} is not null`),
  ],
);
export type SelectChatMessage = typeof chatMessagesTable.$inferSelect;
