import { type BillChange } from "$/lib/utils/bill-changes";
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  index,
  primaryKey,
  snakeCase,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import {
  chatMessageKindEnum,
  chatRoomKindEnum,
  type SettlementStatus,
} from "./enums";
import { settlementsTable, splitGroupsTable, splitsTable } from "./splits";
import { usersTable } from "./users";

export const chatRoomsTable = snakeCase.table(
  "chat_rooms",
  (pg) => ({
    id: pg.serial().primaryKey(),
    kind: chatRoomKindEnum().notNull(),
    groupId: pg
      .integer()
      .references(() => splitGroupsTable.id, { onDelete: "cascade" }),
    userLo: pg
      .integer()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    userHi: pg
      .integer()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    lastMessageAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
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

export type ChatMeta = {
  action?: "created" | "updated" | "deleted";
  description?: string;
  total?: number;
  changes?: BillChange[];
  amount?: number;
  from?: { userId: number | null; name: string };
  to?: { userId: number | null; name: string };
  step?: "opened" | "resolved" | "withdrawn";
  reason?: string;
  status?: SettlementStatus;
  removed?: boolean;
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
    replyToId: pg
      .bigint({ mode: "number" })
      .references((): AnyPgColumn => chatMessagesTable.id, {
        onDelete: "set null",
      }),
    clientId: pg.uuid(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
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

export const chatPresenceTable = snakeCase.table("chat_presence", (pg) => ({
  userId: pg
    .integer()
    .primaryKey()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  lastSeenAt: pg.timestamp({ withTimezone: true }).notNull(),
}));
