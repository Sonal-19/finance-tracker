import { sql } from "drizzle-orm";
import { index, pgEnum, snakeCase, uniqueIndex } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";
import { splitGroupsTable } from "./split-groups.sql";

/**
 * Chat rooms for Split & share. `direct` = two platform users (stored as the
 * lower and higher user id so each pair has one room); `group` = one per
 * split group, whose members are the group's owner plus every member person
 * linked to a user (worked out on read, never copied).
 */
export const chatRoomKinds = ["direct", "group"] as const;
export type ChatRoomKind = (typeof chatRoomKinds)[number];
export const chatRoomKindEnum = pgEnum("chat_room_kind", chatRoomKinds);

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
