import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  index,
  pgEnum,
  pgTable,
  primaryKey,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { usersTable } from "../users/users.sql";
import { settlementsTable, splitGroupsTable, splitsTable } from "./splits.sql";

/**
 * Chat rooms for Split & share. `direct` = two platform users (stored as the
 * lower and higher user id so each pair has one room); `group` = one per
 * split group, whose members are the group's owner plus every member person
 * linked to a user (worked out on read, never copied).
 */
export const chatRoomKinds = ["direct", "group"] as const;
export type ChatRoomKind = (typeof chatRoomKinds)[number];
export const chatRoomKindEnum = pgEnum("chat_room_kind", chatRoomKinds);

export const chatRoomsTable = pgTable(
  "chat_rooms",
  (pg) => ({
    id: pg.serial().primaryKey(),
    kind: chatRoomKindEnum("kind").notNull(),
    groupId: pg
      .integer("group_id")
      .references(() => splitGroupsTable.id, { onDelete: "cascade" }),
    userLo: pg
      .integer("user_lo")
      .references(() => usersTable.id, { onDelete: "cascade" }),
    userHi: pg
      .integer("user_hi")
      .references(() => usersTable.id, { onDelete: "cascade" }),
    lastMessageAt: pg
      .timestamp("last_message_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    createdAt: pg
      .timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  }),
  (t) => [
    uniqueIndex("chat_rooms_group_uq")
      .on(t.groupId)
      .where(sql`${t.groupId} is not null`),
    uniqueIndex("chat_rooms_pair_uq")
      .on(t.userLo, t.userHi)
      .where(sql`${t.userLo} is not null`),
    index("chat_rooms_user_hi_idx")
      .on(t.userHi)
      .where(sql`${t.userHi} is not null`),
  ],
);
export type SelectChatRoom = typeof chatRoomsTable.$inferSelect;

/** `text` = typed by a member; the others are cards the app posts for a
 * split, a payment, a dispute step or a note (`system`). */
export const chatMessageKinds = [
  "text",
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
  amount?: number;
  /** settlement cards: who paid whom (user id null = not on the app). */
  from?: { userId: number | null; name: string };
  to?: { userId: number | null; name: string };
  /** dispute cards */
  step?: "opened" | "resolved" | "withdrawn";
  reason?: string;
  /** settlement cards: the payment was deleted afterwards (it no longer
   * counts; the card stays so the history makes sense). */
  removed?: boolean;
};

export const chatMessagesTable = pgTable(
  "chat_messages",
  (pg) => ({
    id: pg.bigserial({ mode: "number" }).primaryKey(),
    roomId: pg
      .integer("room_id")
      .notNull()
      .references(() => chatRoomsTable.id, { onDelete: "cascade" }),
    /** null = posted by the app (a split card etc. made by nobody in particular). */
    senderId: pg
      .integer("sender_id")
      .references(() => usersTable.id, { onDelete: "set null" }),
    kind: chatMessageKindEnum("kind").notNull().default("text"),
    body: pg.text().notNull().default(""),
    splitId: pg
      .integer("split_id")
      .references(() => splitsTable.id, { onDelete: "set null" }),
    settlementId: pg
      .integer("settlement_id")
      .references(() => settlementsTable.id, { onDelete: "set null" }),
    meta: pg.jsonb().$type<ChatMeta>().notNull().default({}),
    /** The message this one replies to (swipe to reply), same room only.
     * Kept when the original is deleted for everyone (the quote then says
     * so); cleared only if the row itself goes. */
    replyToId: pg
      .bigint("reply_to_id", { mode: "number" })
      .references((): AnyPgColumn => chatMessagesTable.id, {
        onDelete: "set null",
      }),
    /** Browser-made id, so a resent message is never saved twice. */
    clientId: pg.uuid("client_id"),
    createdAt: pg
      .timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    /** Set when the sender deletes it (body is cleared). */
    deletedAt: pg.timestamp("deleted_at", { withTimezone: true }),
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

/** "Delete for me": a member hiding one message from their own view. The
 * message stays for everyone else (and a split / payment card hidden here
 * still counts in balances: hiding never touches money). */
export const chatMessageHidesTable = pgTable(
  "chat_message_hides",
  (pg) => ({
    messageId: pg
      .bigint("message_id", { mode: "number" })
      .notNull()
      .references(() => chatMessagesTable.id, { onDelete: "cascade" }),
    userId: pg
      .integer("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    hiddenAt: pg
      .timestamp("hidden_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  }),
  (t) => [
    primaryKey({ columns: [t.messageId, t.userId] }),
    index("chat_message_hides_user_idx").on(t.userId),
  ],
);

/** Up to which message each member has read a room (unread counts), and up
 * to which one has reached one of their devices (`delivered_id`, the grey
 * double tick; the read id counts as delivered too). */
export const chatReadsTable = pgTable(
  "chat_reads",
  (pg) => ({
    roomId: pg
      .integer("room_id")
      .notNull()
      .references(() => chatRoomsTable.id, { onDelete: "cascade" }),
    userId: pg
      .integer("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    lastReadId: pg.bigint("last_read_id", { mode: "number" }).notNull(),
    deliveredId: pg
      .bigint("delivered_id", { mode: "number" })
      .notNull()
      .default(0),
    readAt: pg
      .timestamp("read_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  }),
  (t) => [
    primaryKey({ columns: [t.roomId, t.userId] }),
    index("chat_reads_user_idx").on(t.userId),
  ],
);

/**
 * When each user was last in the app ("last seen"). Being online right now
 * is in memory (chat-hub.ts); this row is written when they leave and at
 * most once a minute while they're around.
 */
export const chatPresenceTable = pgTable("chat_presence", (pg) => ({
  userId: pg
    .integer("user_id")
    .primaryKey()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  lastSeenAt: pg.timestamp("last_seen_at", { withTimezone: true }).notNull(),
}));

/**
 * A tagged user saying their share of someone's split is wrong. No row =
 * `expected` (they agree, the default). `open` until the split's owner
 * resolves it or the user withdraws it; `decided_at` says when that was.
 */
export const disputeStatuses = ["open", "resolved", "withdrawn"] as const;
export type DisputeStatus = (typeof disputeStatuses)[number];
export const disputeStatusEnum = pgEnum("dispute_status", disputeStatuses);

export const splitDisputesTable = pgTable(
  "split_disputes",
  (pg) => ({
    splitId: pg
      .integer("split_id")
      .notNull()
      .references(() => splitsTable.id, { onDelete: "cascade" }),
    userId: pg
      .integer("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    status: disputeStatusEnum("status").notNull().default("open"),
    reason: pg.text().notNull(),
    createdAt: pg
      .timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    decidedAt: pg.timestamp("decided_at", { withTimezone: true }),
  }),
  (t) => [
    primaryKey({ columns: [t.splitId, t.userId] }),
    index("split_disputes_user_idx").on(t.userId),
  ],
);
