import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
} from "drizzle-orm";
import { db } from "$/db";
import {
  type ChatMessageKind,
  type ChatMeta,
  categoriesTable,
  chatMessageHidesTable,
  chatMessagesTable,
  chatReadsTable,
  chatRoomsTable,
  type DisputeStatus,
  peopleTable,
  type SelectChatMessage,
  type SelectChatRoom,
  settlementsTable,
  splitDisputesTable,
  splitGroupMembersTable,
  splitGroupsTable,
  splitSharesTable,
  splitsTable,
  userBlocksTable,
  usersTable,
} from "$/db/schema";
import { AppError } from "$/lib/errors";
import { amountOf, formatAmount } from "$/lib/utils/money";
import type {
  MessagesQuery,
  SendMessage,
} from "$/lib/validations/chat-validations";
import { type ChatEvent, chatHub, type TypingTarget } from "./chat-hub";
import {
  announceOnline,
  markDelivered,
  notHiddenFor,
  onlineSet,
  presenceOf,
  receipts,
  touchPresence,
  unreadSummary,
} from "./chat-presence";
import { pushService } from "./push-service";
import { rateLimitService } from "./rate-limit-service";
import { splitBalanceService } from "./split-balance-service";

/* ============================ room keys ============================ */

/** A room as one viewer names it: `u<otherUserId>` (direct) or `g<groupId>`. */
export type RoomRef =
  | { kind: "direct"; otherId: number }
  | { kind: "group"; groupId: number };

export function parseKey(key: string): RoomRef | null {
  const m = /^([ug])(\d{1,9})$/.exec(key);
  if (!m) return null;
  const id = Number(m[2]);
  if (!id) return null;
  return m[1] === "u"
    ? { kind: "direct", otherId: id }
    : { kind: "group", groupId: id };
}

export const keyFor = (room: SelectChatRoom, viewerId: number) =>
  room.kind === "group"
    ? `g${room.groupId}`
    : `u${room.userLo === viewerId ? room.userHi : room.userLo}`;

/* ============================ membership ============================ */

/** A group's owner and every member person linked to a platform user. */
export async function groupInfo(groupId: number) {
  const [group] = await db
    .select()
    .from(splitGroupsTable)
    .where(eq(splitGroupsTable.id, groupId))
    .limit(1);
  if (!group) return null;
  const linked = await db
    .select({ userId: peopleTable.linkedUserId })
    .from(splitGroupMembersTable)
    .innerJoin(peopleTable, eq(peopleTable.id, splitGroupMembersTable.personId))
    .where(
      and(
        eq(splitGroupMembersTable.groupId, groupId),
        isNotNull(peopleTable.linkedUserId),
      ),
    );
  const memberIds = [
    ...new Set([group.userId, ...linked.map((l) => l.userId!)]),
  ];
  return { group, memberIds };
}

/** Two users may chat when either has tagged the other (a linked person)
 * and neither has blocked the other. */
async function canDirect(a: number, b: number) {
  if (a === b) return false;
  const [link] = await db
    .select({ id: peopleTable.id })
    .from(peopleTable)
    .where(
      or(
        and(eq(peopleTable.userId, a), eq(peopleTable.linkedUserId, b)),
        and(eq(peopleTable.userId, b), eq(peopleTable.linkedUserId, a)),
      ),
    )
    .limit(1);
  if (!link) return false;
  const [block] = await db
    .select({ id: userBlocksTable.userId })
    .from(userBlocksTable)
    .where(
      or(
        and(
          eq(userBlocksTable.userId, a),
          eq(userBlocksTable.blockedUserId, b),
        ),
        and(
          eq(userBlocksTable.userId, b),
          eq(userBlocksTable.blockedUserId, a),
        ),
      ),
    )
    .limit(1);
  return !block;
}

export async function roomMembers(room: SelectChatRoom) {
  if (room.kind === "direct") return [room.userLo!, room.userHi!];
  return (await groupInfo(room.groupId!))?.memberIds ?? [];
}

/* ============================ rooms ============================ */

async function findDirect(a: number, b: number) {
  const [lo, hi] = a < b ? [a, b] : [b, a];
  const [room] = await db
    .select()
    .from(chatRoomsTable)
    .where(and(eq(chatRoomsTable.userLo, lo), eq(chatRoomsTable.userHi, hi)))
    .limit(1);
  return room ?? null;
}

async function findGroup(groupId: number) {
  const [room] = await db
    .select()
    .from(chatRoomsTable)
    .where(eq(chatRoomsTable.groupId, groupId))
    .limit(1);
  return room ?? null;
}

/** The pair's room, made (and filled with their past splits) on first use. */
export async function ensureDirect(a: number, b: number) {
  const found = await findDirect(a, b);
  if (found) return found;
  const [lo, hi] = a < b ? [a, b] : [b, a];
  const [made] = await db
    .insert(chatRoomsTable)
    .values({ kind: "direct", userLo: lo, userHi: hi })
    .onConflictDoNothing()
    .returning();
  if (!made) return (await findDirect(a, b))!;
  await backfill(made);
  return made;
}

export async function ensureGroup(groupId: number) {
  const found = await findGroup(groupId);
  if (found) return found;
  const [made] = await db
    .insert(chatRoomsTable)
    .values({ kind: "group", groupId })
    .onConflictDoNothing()
    .returning();
  if (!made) return (await findGroup(groupId))!;
  await backfill(made);
  return made;
}

/** Opens (or makes) the room `key` for `viewerId`; null when they may not. */
export async function openRoom(viewerId: number, key: string) {
  const ref = parseKey(key);
  if (!ref) return null;
  if (ref.kind === "direct") {
    if (!(await canDirect(viewerId, ref.otherId))) return null;
    const room = await ensureDirect(viewerId, ref.otherId);
    return { room, memberIds: [viewerId, ref.otherId], group: null };
  }
  const info = await groupInfo(ref.groupId);
  if (!info?.memberIds.includes(viewerId)) return null;
  const room = await ensureGroup(ref.groupId);
  return { room, memberIds: info.memberIds, group: info.group };
}

/* ============================ cards for splits & payments ============================ */

type Who = { userId: number | null; name: string };

/** Who paid whom for a settlement, in plain names. */
async function settlementParties(s: typeof settlementsTable.$inferSelect) {
  const [row] = await db
    .select({
      personName: peopleTable.name,
      linked: peopleTable.linkedUserId,
      linkedName: usersTable.name,
    })
    .from(peopleTable)
    .leftJoin(usersTable, eq(usersTable.id, peopleTable.linkedUserId))
    .where(eq(peopleTable.id, s.personId))
    .limit(1);
  const [owner] = await db
    .select({ name: usersTable.name })
    .from(usersTable)
    .where(eq(usersTable.id, s.userId))
    .limit(1);
  const person: Who = {
    userId: row?.linked ?? null,
    name: row?.linkedName ?? row?.personName ?? "Someone",
  };
  const me: Who = { userId: s.userId, name: owner?.name ?? "Someone" };
  return s.direction === "received"
    ? { from: person, to: me, linked: row?.linked ?? null }
    : { from: me, to: person, linked: row?.linked ?? null };
}

/** Puts every split and payment two users (or a group) already share into
 * a room the first time it is made, dated when each happened. */
async function backfill(room: SelectChatRoom) {
  const S = splitsTable;
  const linkedIn = (ownerCol: number, other: number) =>
    and(
      eq(S.userId, ownerCol),
      isNull(S.groupId),
      or(
        sql`exists (select 1 from ${splitSharesTable} ss join ${peopleTable} p on p.id = ss.person_id where ss.split_id = ${S.id} and p.linked_user_id = ${other})`,
        sql`exists (select 1 from ${peopleTable} p where p.id = ${S.paidByPersonId} and p.linked_user_id = ${other})`,
      ),
    );
  const splitWhere =
    room.kind === "group"
      ? eq(S.groupId, room.groupId!)
      : or(
          linkedIn(room.userLo!, room.userHi!),
          linkedIn(room.userHi!, room.userLo!),
        );
  const splits = await db
    .select({
      id: S.id,
      userId: S.userId,
      description: S.description,
      total: S.total,
      createdAt: S.createdAt,
    })
    .from(S)
    .where(splitWhere)
    .orderBy(desc(S.createdAt))
    .limit(200);

  const ST = settlementsTable;
  const paidBetween = (owner: number, other: number) =>
    and(
      eq(ST.userId, owner),
      isNull(ST.groupId),
      sql`exists (select 1 from ${peopleTable} p where p.id = ${ST.personId} and p.linked_user_id = ${other})`,
    );
  const settlements = await db
    .select()
    .from(ST)
    .where(
      room.kind === "group"
        ? eq(ST.groupId, room.groupId!)
        : or(
            paidBetween(room.userLo!, room.userHi!),
            paidBetween(room.userHi!, room.userLo!),
          ),
    )
    .orderBy(desc(ST.createdAt))
    .limit(200);

  const rows: (typeof chatMessagesTable.$inferInsert)[] = splits.map((s) => ({
    roomId: room.id,
    senderId: s.userId,
    kind: "split" as const,
    splitId: s.id,
    meta: {
      action: "created" as const,
      description: s.description,
      total: s.total,
    },
    createdAt: s.createdAt,
  }));
  for (const s of settlements) {
    const p = await settlementParties(s);
    rows.push({
      roomId: room.id,
      senderId: s.userId,
      kind: "settlement",
      settlementId: s.id,
      meta: { amount: s.amount, from: p.from, to: p.to },
      createdAt: s.createdAt,
    });
  }
  if (!rows.length) return;
  // Oldest first, so ids follow the dates the room is shown in.
  rows.sort((a, b) => a.createdAt!.getTime() - b.createdAt!.getTime());
  await db.insert(chatMessagesTable).values(rows);
  const last = rows.reduce(
    (a, r) => (r.createdAt! > a ? r.createdAt! : a),
    new Date(0),
  );
  await db
    .update(chatRoomsTable)
    .set({ lastMessageAt: last })
    .where(eq(chatRoomsTable.id, room.id));
}

/** The rooms a split's card belongs in: its group's, else one per linked
 * person on it (sharing or paying) with the owner. */
export async function splitRooms(ownerId: number, splitId: number) {
  const [split] = await db
    .select({ groupId: splitsTable.groupId, payer: splitsTable.paidByPersonId })
    .from(splitsTable)
    .where(and(eq(splitsTable.id, splitId), eq(splitsTable.userId, ownerId)))
    .limit(1);
  if (!split) return [];
  if (split.groupId) {
    const info = await groupInfo(split.groupId);
    if (!info || info.memberIds.length < 2) return [];
    return [await ensureGroup(split.groupId)];
  }
  const linked = await db
    .selectDistinct({ userId: peopleTable.linkedUserId })
    .from(peopleTable)
    .where(
      and(
        isNotNull(peopleTable.linkedUserId),
        or(
          inArray(
            peopleTable.id,
            db
              .select({ id: sql<number>`${splitSharesTable.personId}` })
              .from(splitSharesTable)
              .where(eq(splitSharesTable.splitId, splitId)),
          ),
          split.payer ? eq(peopleTable.id, split.payer) : undefined,
        ),
      ),
    );
  const rooms: SelectChatRoom[] = [];
  for (const l of linked)
    if (l.userId && l.userId !== ownerId)
      rooms.push(await ensureDirect(ownerId, l.userId));
  return rooms;
}

/** Posts a split card (made / changed / deleted) to every room it belongs in.
 * `rooms` is passed for a delete, worked out before the split was gone. */
export async function postSplitCard(
  ownerId: number,
  splitId: number,
  action: "created" | "updated" | "deleted",
  info: { description: string; total: number },
  rooms?: SelectChatRoom[],
) {
  const targets = rooms ?? (await splitRooms(ownerId, splitId));
  for (const room of targets) {
    if (action === "created") {
      // The room may have just been made, with this split backfilled.
      const [had] = await db
        .select({ id: chatMessagesTable.id })
        .from(chatMessagesTable)
        .where(
          and(
            eq(chatMessagesTable.roomId, room.id),
            eq(chatMessagesTable.splitId, splitId),
          ),
        )
        .limit(1);
      if (had) continue;
    }
    await postMessage(room, {
      senderId: ownerId,
      kind: "split",
      splitId: action === "deleted" ? null : splitId,
      meta: { action, ...info },
    });
    // Older cards of the same split show its new state.
    if (action !== "created") await broadcast(room, { t: "refresh" });
  }
}

export async function postSettlementCard(settlementId: number) {
  const [s] = await db
    .select()
    .from(settlementsTable)
    .where(eq(settlementsTable.id, settlementId))
    .limit(1);
  if (!s) return;
  const p = await settlementParties(s);
  const room = s.groupId
    ? (await groupInfo(s.groupId))?.memberIds.includes(p.linked ?? -1)
      ? await ensureGroup(s.groupId)
      : null
    : p.linked && p.linked !== s.userId
      ? await ensureDirect(s.userId, p.linked)
      : null;
  if (!room) return;
  await postMessage(room, {
    senderId: s.userId,
    kind: "settlement",
    settlementId: s.id,
    meta: { amount: s.amount, from: p.from, to: p.to },
  });
}

/** `userId` and `otherId` are both members of group `groupId` (its owner
 * or a linked member person). */
export async function sharesGroup(
  userId: number,
  otherId: number | null,
  groupId: number,
) {
  if (!otherId) return false;
  const info = await groupInfo(groupId);
  return !!info?.memberIds.includes(userId) && info.memberIds.includes(otherId);
}

/** Before a payment is deleted: its cards keep their names and amount but
 * say it no longer counts, and every room showing one refreshes (its
 * balance moved). */
export async function markSettlementCardsRemoved(
  ownerId: number,
  settlementId: number,
) {
  const M = chatMessagesTable;
  const rows = await db
    .update(M)
    .set({ meta: sql`${M.meta} || '{"removed":true}'::jsonb` })
    .where(
      and(
        eq(M.settlementId, settlementId),
        sql`exists (select 1 from ${settlementsTable} s where s.id = ${settlementId} and s.user_id = ${ownerId})`,
      ),
    )
    .returning({ roomId: M.roomId });
  const ids = [...new Set(rows.map((r) => r.roomId))];
  if (!ids.length) return;
  const rooms = await db
    .select()
    .from(chatRoomsTable)
    .where(inArray(chatRoomsTable.id, ids));
  for (const room of rooms) await broadcast(room, { t: "refresh" });
}

/* ============================ posting ============================ */

async function broadcast(
  room: SelectChatRoom,
  event: { t: "refresh" } | { t: "new"; id: number; from?: number | null },
  members?: number[],
) {
  for (const m of members ?? (await roomMembers(room)))
    chatHub.send(m, { ...event, key: keyFor(room, m) } as ChatEvent);
}

/** One line for a push / the room list. */
export function previewOf(
  m: Pick<SelectChatMessage, "kind" | "body" | "meta" | "deletedAt">,
  senderName: string | null,
) {
  const meta = m.meta;
  if (m.deletedAt) return "Message deleted";
  switch (m.kind) {
    case "text":
      return m.body;
    case "split": {
      const verb =
        meta.action === "deleted"
          ? "deleted"
          : meta.action === "updated"
            ? "updated"
            : "added";
      return `${senderName ?? "Someone"} ${verb} "${meta.description}" · ${formatAmount(meta.total)}`;
    }
    case "settlement":
      return `${meta.from?.name} paid ${meta.to?.name} ${formatAmount(meta.amount)}`;
    case "dispute":
      return meta.step === "opened"
        ? `${senderName} disputed "${meta.description}"`
        : meta.step === "resolved"
          ? `Dispute on "${meta.description}" resolved`
          : `${senderName} withdrew the dispute on "${meta.description}"`;
    default:
      return m.body;
  }
}

/** Saves a message, moves the room up the list, pings every member's open
 * tabs and pushes it to members with none open. */
export async function postMessage(
  room: SelectChatRoom,
  values: {
    senderId: number | null;
    kind: ChatMessageKind;
    body?: string;
    splitId?: number | null;
    settlementId?: number | null;
    meta?: ChatMeta;
    clientId?: string | null;
    replyToId?: number | null;
  },
) {
  const [row] = await db
    .insert(chatMessagesTable)
    .values({ roomId: room.id, ...values, meta: values.meta ?? {} })
    .onConflictDoNothing()
    .returning();
  if (!row) {
    // The same clientId came in twice: answer with the first.
    const [again] = await db
      .select()
      .from(chatMessagesTable)
      .where(
        and(
          eq(chatMessagesTable.senderId, values.senderId!),
          eq(chatMessagesTable.clientId, values.clientId!),
        ),
      )
      .limit(1);
    return again!;
  }
  await db
    .update(chatRoomsTable)
    .set({ lastMessageAt: row.createdAt })
    .where(eq(chatRoomsTable.id, room.id));
  if (values.senderId)
    await markRead(room.id, values.senderId, row.id).catch(() => {});

  const members = await roomMembers(room);
  // Members with a chat screen open get it this instant: delivered.
  const live = members.filter(
    (m) => m !== values.senderId && chatHub.online(m),
  );
  await Promise.all(
    live.map((m) => markDelivered(m, [{ roomId: room.id, id: row.id }])),
  ).catch(() => {});
  if (values.senderId) chatHub.stopTyping(values.senderId, room.id);
  await broadcast(
    room,
    { t: "new", id: row.id, from: values.senderId },
    members,
  );
  void pushOffline(room, row, members).catch((e) =>
    console.error("[Chat] push failed", e),
  );
  return row;
}

async function pushOffline(
  room: SelectChatRoom,
  row: SelectChatMessage,
  members: number[],
) {
  const away = members.filter((m) => m !== row.senderId && !chatHub.online(m));
  if (!away.length) return;
  const [sender] = row.senderId
    ? await db
        .select({ name: usersTable.name })
        .from(usersTable)
        .where(eq(usersTable.id, row.senderId))
        .limit(1)
    : [];
  const group =
    room.kind === "group"
      ? (
          await db
            .select({ name: splitGroupsTable.name })
            .from(splitGroupsTable)
            .where(eq(splitGroupsTable.id, room.groupId!))
            .limit(1)
        )[0]
      : null;
  const text = previewOf(row, sender?.name ?? null).slice(0, 180);
  for (const m of away) {
    const key = keyFor(room, m);
    await pushService.sendToUser(m, [
      {
        title: group ? group.name : (sender?.name ?? "Split & share"),
        body: group && row.kind === "text" ? `${sender?.name}: ${text}` : text,
        tag: `chat:${key}`,
        url: `/chat/${key}`,
        channel: "chat",
      },
    ]);
  }
}

/** Reading message `id` reads everything shown above it. The room is shown
 * by date but unread counts go by id, and backfilled cards carry old dates
 * with new ids, so the read mark is the highest id at or before `id` in
 * display order, not `id` itself. */
export async function markRead(roomId: number, userId: number, id: number) {
  const M = chatMessagesTable;
  const [row] = await db
    .select({ upTo: sql<number | null>`max(${M.id})` })
    .from(M)
    .where(
      and(
        eq(M.roomId, roomId),
        sql`(${M.createdAt}, ${M.id}) <= (select m2.created_at, m2.id from ${M} m2 where m2.id = ${id} and m2.room_id = ${roomId})`,
      ),
    );
  const upTo = Math.max(id, Number(row?.upTo ?? 0));
  await db
    .insert(chatReadsTable)
    .values({ roomId, userId, lastReadId: upTo })
    .onConflictDoUpdate({
      target: [chatReadsTable.roomId, chatReadsTable.userId],
      set: {
        lastReadId: sql`greatest(${chatReadsTable.lastReadId}, ${upTo})`,
        readAt: new Date(),
      },
    });
}

/** user:key → the room and who hears typing there. Typing repeats every
 * few seconds, so this saves two queries per ping; membership changes show
 * up within TYPING_CACHE_MS. */
const typingRooms = new Map<
  string,
  { roomId: number; targets: TypingTarget[]; at: number } | null
>();
const TYPING_CACHE_MS = 30_000;

async function typingRoom(userId: number, key: string) {
  const id = `${userId}:${key}`;
  const hit = typingRooms.get(id);
  if (hit !== undefined && Date.now() - (hit?.at ?? 0) < TYPING_CACHE_MS)
    return hit;
  const ref = parseKey(key);
  const room = !ref
    ? null
    : ref.kind === "direct"
      ? await findDirect(userId, ref.otherId)
      : await findGroup(ref.groupId);
  const members = room ? await roomMembers(room) : [];
  const value =
    room && members.includes(userId)
      ? {
          roomId: room.id,
          targets: members
            .filter((m) => m !== userId)
            .map((m) => ({ userId: m, key: keyFor(room, m) })),
          at: Date.now(),
        }
      : null;
  if (typingRooms.size > 5000) typingRooms.clear();
  typingRooms.set(id, value ?? null);
  return value;
}

/** Typing start/stop goes to the other members' open tabs only; nothing is
 * saved. */
export async function relayTyping(
  userId: number,
  name: string,
  key: string,
  on: boolean,
) {
  const room = await typingRoom(userId, key);
  if (!room) return;
  chatHub.typing(userId, name, room.roomId, room.targets, on);
}

/* ============================ reading ============================ */

export const PAGE = 40;

/** Rooms this user is in, newest first, with the last message and unread count. */
export async function roomsFor(userId: number) {
  const R = chatRoomsTable;
  const rooms = await db
    .select()
    .from(R)
    .where(
      or(
        eq(R.userLo, userId),
        eq(R.userHi, userId),
        sql`${R.groupId} in (select g.id from ${splitGroupsTable} g where g.user_id = ${userId}
            union select m.group_id from ${splitGroupMembersTable} m join ${peopleTable} p on p.id = m.person_id where p.linked_user_id = ${userId})`,
      ),
    )
    .orderBy(desc(R.lastMessageAt));
  if (!rooms.length) return [];
  const ids = rooms.map((r) => r.id);

  const [lasts, unread, groups] = await Promise.all([
    db
      .selectDistinctOn([chatMessagesTable.roomId])
      .from(chatMessagesTable)
      .where(and(inArray(chatMessagesTable.roomId, ids), notHiddenFor(userId)))
      .orderBy(
        chatMessagesTable.roomId,
        desc(chatMessagesTable.createdAt),
        desc(chatMessagesTable.id),
      ),
    db
      .select({
        roomId: chatMessagesTable.roomId,
        n: sql<number>`count(*)::int`,
      })
      .from(chatMessagesTable)
      .leftJoin(
        chatReadsTable,
        and(
          eq(chatReadsTable.roomId, chatMessagesTable.roomId),
          eq(chatReadsTable.userId, userId),
        ),
      )
      .where(
        and(
          inArray(chatMessagesTable.roomId, ids),
          sql`${chatMessagesTable.id} > coalesce(${chatReadsTable.lastReadId}, 0)`,
          sql`${chatMessagesTable.senderId} is distinct from ${userId}`,
          notHiddenFor(userId),
        ),
      )
      .groupBy(chatMessagesTable.roomId),
    db
      .select()
      .from(splitGroupsTable)
      .where(
        inArray(
          splitGroupsTable.id,
          rooms.filter((r) => r.groupId).map((r) => r.groupId!),
        ),
      ),
  ]);
  const otherIds = [
    ...new Set([
      ...rooms
        .filter((r) => r.kind === "direct")
        .map((r) => (r.userLo === userId ? r.userHi! : r.userLo!)),
      ...lasts.map((l) => l.senderId).filter((x): x is number => !!x),
    ]),
  ];
  const users = otherIds.length
    ? await db
        .select({
          id: usersTable.id,
          name: usersTable.name,
          username: usersTable.username,
        })
        .from(usersTable)
        .where(inArray(usersTable.id, otherIds))
    : [];
  const userById = new Map(users.map((u) => [u.id, u]));
  const online = await onlineSet(
    userId,
    rooms
      .filter((r) => r.kind === "direct")
      .map((r) => (r.userLo === userId ? r.userHi! : r.userLo!)),
  );
  const base0 = {
    key: "",
    kind: "direct" as SelectChatRoom["kind"],
    lastMessageAt: new Date(),
    unread: 0,
    last: null as {
      /** The newest message (display order), for "mark read" from the list. */
      id: number;
      text: string;
      mine: boolean;
      senderName: string | null;
      kind: ChatMessageKind;
    } | null,
  };

  type Item = typeof base0 & {
    title: string;
    icon: string | null;
    color: string | null;
    userId: number | null;
    username: string | null;
    /** Direct chats: the other person is in the app now (when both show it). */
    online: boolean;
  };
  return rooms.flatMap((r): Item[] => {
    const last = lasts.find((l) => l.roomId === r.id) ?? null;
    const sender = last?.senderId ? userById.get(last.senderId) : null;
    const base = {
      key: keyFor(r, userId),
      kind: r.kind,
      lastMessageAt: r.lastMessageAt,
      unread: unread.find((u) => u.roomId === r.id)?.n ?? 0,
      last: last
        ? {
            id: last.id,
            text: previewOf(last, sender?.name ?? null),
            mine: last.senderId === userId,
            senderName: sender?.name ?? null,
            kind: last.kind,
          }
        : null,
    };
    if (r.kind === "group") {
      const g = groups.find((x) => x.id === r.groupId);
      if (!g) return [];
      return [
        {
          ...base,
          title: g.name,
          icon: g.icon,
          color: g.color,
          userId: null,
          username: null,
          online: false,
        },
      ];
    }
    const other = userById.get(r.userLo === userId ? r.userHi! : r.userLo!);
    return [
      {
        ...base,
        title: other?.name ?? "Someone",
        icon: null,
        color: null,
        userId: other?.id ?? null,
        username: other?.username ?? null,
        online: !!other && online.has(other.id),
      },
    ];
  });
}

/** Messages of a room: the latest page, older than `before`, or newer than `after`. */
export async function roomMessages(
  roomId: number,
  viewerId: number,
  page: { before?: number; after?: number },
) {
  const M = chatMessagesTable;
  const visible = notHiddenFor(viewerId);
  if (page.after !== undefined) {
    return db
      .select()
      .from(M)
      .where(and(eq(M.roomId, roomId), sql`${M.id} > ${page.after}`, visible))
      .orderBy(asc(M.createdAt), asc(M.id))
      .limit(200);
  }
  let cursor = sql`true`;
  if (page.before !== undefined) {
    const [ref] = await db
      .select({ createdAt: M.createdAt })
      .from(M)
      .where(and(eq(M.roomId, roomId), eq(M.id, page.before)))
      .limit(1);
    if (ref)
      cursor = sql`(${M.createdAt}, ${M.id}) < (${ref.createdAt.toISOString()}::timestamptz, ${page.before})`;
  }
  const rows = await db
    .select()
    .from(M)
    .where(and(eq(M.roomId, roomId), cursor, visible))
    .orderBy(desc(M.createdAt), desc(M.id))
    .limit(PAGE + 1);
  return rows.reverse();
}

export type DisputeView = {
  userId: number;
  name: string;
  status: DisputeStatus;
  reason: string;
  createdAt: Date;
  decidedAt: Date | null;
};

/** Messages as `viewerId` sees them: split cards say what each bill means
 * for them (their share, who paid, disputes). */
export async function hydrateMessages(
  viewerId: number,
  rows: SelectChatMessage[],
) {
  if (!rows.length) return [];
  // Quoted originals (replies): fetched by id, so a quote shows even when
  // the original is on an older page or hidden from this viewer.
  const replyIds = [
    ...new Set(rows.map((r) => r.replyToId).filter((x): x is number => !!x)),
  ];
  const quoted = replyIds.length
    ? await db
        .select()
        .from(chatMessagesTable)
        .where(inArray(chatMessagesTable.id, replyIds))
    : [];
  const senderIds = [
    ...new Set(
      [...rows, ...quoted]
        .map((r) => r.senderId)
        .filter((x): x is number => !!x),
    ),
  ];
  const splitIds = [
    ...new Set(rows.map((r) => r.splitId).filter((x): x is number => !!x)),
  ];
  const [senders, cards] = await Promise.all([
    senderIds.length
      ? db
          .select({ id: usersTable.id, name: usersTable.name })
          .from(usersTable)
          .where(inArray(usersTable.id, senderIds))
      : [],
    splitCards(viewerId, splitIds),
  ]);
  const nameOf = (id: number | null) =>
    senders.find((s) => s.id === id)?.name ?? null;
  return rows.map((r) => {
    const sender = senders.find((s) => s.id === r.senderId);
    const meta = { ...r.meta };
    if (meta.total !== undefined) meta.total = amountOf(meta.total);
    if (meta.amount !== undefined) meta.amount = amountOf(meta.amount);
    const q = r.replyToId ? quoted.find((x) => x.id === r.replyToId) : null;
    return {
      id: r.id,
      clientId: r.clientId,
      kind: r.kind,
      body: r.deletedAt ? "" : r.body,
      createdAt: r.createdAt,
      deleted: !!r.deletedAt,
      mine: r.senderId === viewerId,
      sender: sender ? { id: sender.id, name: sender.name } : null,
      meta,
      split: r.splitId ? (cards.get(r.splitId) ?? null) : null,
      replyTo: q
        ? {
            id: q.id,
            kind: q.kind,
            mine: q.senderId === viewerId,
            senderName: nameOf(q.senderId),
            preview: previewOf(q, nameOf(q.senderId)).slice(0, 200),
          }
        : null,
    };
  });
}
export type ChatMessageView = Awaited<
  ReturnType<typeof hydrateMessages>
>[number];

/** What each split means for the viewer: their share, who paid, its effect
 * on what they and the owner owe each other, and any disputes. */
async function splitCards(viewerId: number, ids: number[]) {
  const out = new Map<number, ReturnType<typeof card>>();
  if (!ids.length) return out;
  const linkedUser = usersTable;
  const [splits, shares, disputes] = await Promise.all([
    db
      .select({
        split: splitsTable,
        ownerName: usersTable.name,
        category: {
          name: categoriesTable.name,
          icon: categoriesTable.icon,
          color: categoriesTable.color,
        },
        payerName: peopleTable.name,
        payerLinked: peopleTable.linkedUserId,
      })
      .from(splitsTable)
      .innerJoin(usersTable, eq(usersTable.id, splitsTable.userId))
      .leftJoin(categoriesTable, eq(categoriesTable.id, splitsTable.categoryId))
      .leftJoin(peopleTable, eq(peopleTable.id, splitsTable.paidByPersonId))
      .where(inArray(splitsTable.id, ids)),
    db
      .select({
        splitId: splitSharesTable.splitId,
        personId: splitSharesTable.personId,
        amount: splitSharesTable.amount,
        name: peopleTable.name,
        linked: peopleTable.linkedUserId,
        linkedName: linkedUser.name,
      })
      .from(splitSharesTable)
      .leftJoin(peopleTable, eq(peopleTable.id, splitSharesTable.personId))
      .leftJoin(linkedUser, eq(linkedUser.id, peopleTable.linkedUserId))
      .where(inArray(splitSharesTable.splitId, ids))
      .orderBy(splitSharesTable.id),
    db
      .select({
        splitId: splitDisputesTable.splitId,
        userId: splitDisputesTable.userId,
        name: usersTable.name,
        status: splitDisputesTable.status,
        reason: splitDisputesTable.reason,
        createdAt: splitDisputesTable.createdAt,
        decidedAt: splitDisputesTable.decidedAt,
      })
      .from(splitDisputesTable)
      .innerJoin(usersTable, eq(usersTable.id, splitDisputesTable.userId))
      .where(inArray(splitDisputesTable.splitId, ids)),
  ]);

  function card(s: (typeof splits)[number]) {
    const sp = s.split;
    const mine = shares.filter((x) => x.splitId === sp.id);
    const ownerShare = mine.find((x) => x.personId === null)?.amount ?? 0;
    const isOwner = sp.userId === viewerId;
    const viewerShare = isOwner
      ? ownerShare
      : (mine.find((x) => x.linked === viewerId)?.amount ?? null);
    const payerIsViewer = isOwner
      ? sp.paidByPersonId === null
      : s.payerLinked === viewerId;
    // Same rules as splitBalanceService.ofPeople: only the owner ↔ viewer debt moves.
    let effect = 0;
    if (isOwner)
      effect = sp.paidByPersonId === null ? sp.total - ownerShare : -ownerShare;
    else if (sp.paidByPersonId === null && viewerShare !== null)
      effect = -viewerShare;
    else if (payerIsViewer) effect = ownerShare;
    const ds = disputes.filter((d) => d.splitId === sp.id);
    return {
      id: sp.id,
      description: sp.description,
      total: amountOf(sp.total),
      date: sp.date,
      note: sp.note,
      updatedAt: sp.updatedAt,
      category: s.category?.name ? s.category : null,
      owner: { id: sp.userId, name: s.ownerName },
      paidBy: {
        name:
          sp.paidByPersonId === null ? s.ownerName : (s.payerName ?? "Someone"),
        isMe: payerIsViewer,
      },
      shares: mine.map((x) => ({
        name:
          x.personId === null ? s.ownerName : (x.linkedName ?? x.name ?? "?"),
        amount: amountOf(x.amount),
        isMe: x.personId === null ? isOwner : x.linked === viewerId,
      })),
      role: isOwner
        ? ("owner" as const)
        : viewerShare !== null
          ? ("participant" as const)
          : ("viewer" as const),
      myShare: viewerShare === null ? null : amountOf(viewerShare),
      /** + the viewer is owed this by the owner (or, for the owner, by the
       * others), − the viewer owes it. */
      myEffect: amountOf(effect),
      disputes: ds.map(({ splitId: _s, ...d }) => d),
      myDispute: ds.find((d) => d.userId === viewerId)?.status ?? null,
    };
  }
  for (const s of splits) out.set(s.split.id, card(s));
  return out;
}

/* ============================ balances ============================ */

/** Between two users: both users' books combined (the same number
 * `splitBalanceService.combined` gives each of them for the other). + `otherId` owes the
 * viewer, − the viewer owes them. */
async function pairBalance(viewerId: number, otherId: number) {
  const persons = await db
    .select({ id: peopleTable.id, userId: peopleTable.userId })
    .from(peopleTable)
    .where(
      or(
        and(
          eq(peopleTable.userId, viewerId),
          eq(peopleTable.linkedUserId, otherId),
        ),
        and(
          eq(peopleTable.userId, otherId),
          eq(peopleTable.linkedUserId, viewerId),
        ),
      ),
    );
  const myPerson = persons.find((p) => p.userId === viewerId) ?? null;
  const theirPerson = persons.find((p) => p.userId === otherId) ?? null;
  const [mine, theirs] = await Promise.all([
    myPerson
      ? splitBalanceService
          .ofPeople(viewerId)
          .then((m) => m.get(myPerson.id)?.net ?? 0)
      : 0,
    theirPerson
      ? splitBalanceService
          .ofPeople(otherId)
          .then((m) => m.get(theirPerson.id)?.net ?? 0)
      : 0,
  ]);
  return { mine, theirs, myPersonId: myPerson?.id ?? null };
}

const userCard = (id: number) =>
  db
    .select({
      id: usersTable.id,
      name: usersTable.name,
      username: usersTable.username,
      upiId: usersTable.upiId,
    })
    .from(usersTable)
    .where(eq(usersTable.id, id))
    .limit(1)
    .then((r) => r[0]!);

/** What the viewer and the room's other side owe each other right now, with
 * the UPI IDs needed to pay. Every number is the overall balance between two
 * people (both their books, every group and bill), the same one the people,
 * person and group pages show, so a payment recorded anywhere moves it
 * everywhere. Direct: the viewer and the other user. Group, as a member:
 * them and the group's owner (group bills live in the owner's books).
 * Group, as the owner: each member. */
export async function roomBalance(
  viewerId: number,
  room: SelectChatRoom,
  group: typeof splitGroupsTable.$inferSelect | null,
) {
  type Member = {
    personId: number;
    userId: number | null;
    name: string;
    net: number;
  };
  const otherId =
    room.kind === "direct"
      ? room.userLo === viewerId
        ? room.userHi!
        : room.userLo!
      : group!.userId;

  if (room.kind === "direct" || otherId !== viewerId) {
    const [pair, other, me] = await Promise.all([
      pairBalance(viewerId, otherId),
      userCard(otherId),
      userCard(viewerId),
    ]);
    return {
      kind: room.kind,
      /** + they owe the viewer, − the viewer owes them. */
      net: amountOf(pair.mine - pair.theirs),
      fromMyBooks: amountOf(pair.mine),
      fromTheirBooks: amountOf(-pair.theirs),
      myPersonId: pair.myPersonId,
      myUpiId: me.upiId,
      other,
      members: [] as Member[],
    };
  }

  // The group's owner: each member person, linked or not.
  const g = group!;
  const [owner, people, balances] = await Promise.all([
    userCard(g.userId),
    db
      .select({
        id: peopleTable.id,
        name: peopleTable.name,
        linked: peopleTable.linkedUserId,
        linkedName: usersTable.name,
      })
      .from(splitGroupMembersTable)
      .innerJoin(
        peopleTable,
        eq(peopleTable.id, splitGroupMembersTable.personId),
      )
      .leftJoin(usersTable, eq(usersTable.id, peopleTable.linkedUserId))
      .where(eq(splitGroupMembersTable.groupId, g.id)),
    splitBalanceService.combined(g.userId),
  ]);
  const members: Member[] = people.map((p) => ({
    personId: p.id,
    userId: p.linked,
    name: p.linkedName ?? p.name,
    net: amountOf(balances.get(p.id)?.net ?? 0),
  }));
  return {
    kind: "group" as const,
    net: members.reduce((a, m) => a + m.net, 0),
    fromMyBooks: 0,
    fromTheirBooks: 0,
    myPersonId: null as number | null,
    myUpiId: owner.upiId,
    other: owner,
    members,
  };
}

/** Members of a room with names (for the header and "who's typing"). */
export async function memberProfiles(ids: number[]) {
  if (!ids.length) return [];
  return db
    .select({
      id: usersTable.id,
      name: usersTable.name,
      username: usersTable.username,
    })
    .from(usersTable)
    .where(inArray(usersTable.id, ids));
}

/* ============================ disputes ============================ */

/** The split as a tagged user on it sees it (null = they aren't on it). */
export async function splitForParticipant(userId: number, splitId: number) {
  const [row] = await db
    .select({ split: splitsTable })
    .from(splitsTable)
    .innerJoin(splitSharesTable, eq(splitSharesTable.splitId, splitsTable.id))
    .innerJoin(peopleTable, eq(peopleTable.id, splitSharesTable.personId))
    .where(
      and(eq(splitsTable.id, splitId), eq(peopleTable.linkedUserId, userId)),
    )
    .limit(1);
  return row?.split ?? null;
}

/** Rooms where both the split's owner and `userId` see the split's card. */
export async function disputeRooms(
  split: typeof splitsTable.$inferSelect,
  userId: number,
) {
  if (split.groupId) {
    const info = await groupInfo(split.groupId);
    return info ? [await ensureGroup(split.groupId)] : [];
  }
  return [await ensureDirect(split.userId, userId)];
}

/* ============================ the chat screens ============================ */

const p = (name: string) => sql.placeholder(name);
const NOT_FOUND = "Chat not found";
const MESSAGE_NOT_FOUND = "Message not found";

const messageRoomQuery = db
  .select({ room: chatRoomsTable })
  .from(chatMessagesTable)
  .innerJoin(chatRoomsTable, eq(chatRoomsTable.id, chatMessagesTable.roomId))
  .where(eq(chatMessagesTable.id, p("id")))
  .limit(1)
  .prepare("chat_message_room");

const inRoomQuery = db.query.chatMessagesTable
  .findFirst({
    where: { id: p("id"), roomId: p("roomId") },
    columns: { id: true },
  })
  .prepare("chat_message_in_room");

const linkedPersonQuery = db.query.peopleTable
  .findFirst({
    where: { userId: p("userId"), linkedUserId: p("linkedUserId") },
    columns: { id: true },
  })
  .prepare("chat_linked_person");

/** Tells every member's open chat (and this user's other devices) to reload. */
function refreshRoom(room: SelectChatRoom, memberIds: number[]) {
  for (const m of memberIds)
    chatHub.send(m, { t: "refresh", key: keyFor(room, m) });
}

/** What the chat controller serves; the functions above stay the building
 * blocks splits, settlements and disputes post cards with. */
class ChatService {
  async #open(userId: number, key: string) {
    const opened = await openRoom(userId, key);
    if (!opened) throw new AppError(404, NOT_FOUND);
    return opened;
  }

  /** The room of message `id`, when `userId` is (still) one of its members. */
  async #memberRoomOf(userId: number, id: number) {
    const [row] = await messageRoomQuery.execute({ id });
    if (!row || !(await roomMembers(row.room)).includes(userId))
      throw new AppError(404, MESSAGE_NOT_FOUND);
    return row.room;
  }

  rooms(userId: number) {
    return roomsFor(userId);
  }

  /** The app shell's minute poll: unread chats for the floating button. It
   * doubles as the "I'm here" check-in and marks new messages delivered. */
  async unread(userId: number) {
    const wasHere = chatHub.present(userId);
    touchPresence(userId);
    void announceOnline(userId, wasHere).catch(() => {});
    const rooms = await unreadSummary(userId);
    if (rooms.length) {
      const moved = await markDelivered(
        userId,
        rooms.map((r) => ({ roomId: r.room.id, id: r.maxId })),
      );
      // Senders' grey double ticks.
      for (const r of rooms)
        if (moved.includes(r.room.id))
          for (const m of await roomMembers(r.room))
            if (m !== userId)
              chatHub.send(m, { t: "refresh", key: keyFor(r.room, m) });
    }
    return {
      total: rooms.reduce((a, r) => a + r.n, 0),
      rooms: rooms.length,
      /** The chat with the newest unread message. */
      key: rooms[0] ? keyFor(rooms[0].room, userId) : null,
    };
  }

  async presence(userId: number, key: string) {
    const { memberIds } = await this.#open(userId, key);
    return presenceOf(userId, memberIds);
  }

  /** The room header, its balance and the newest page of messages. */
  async room(userId: number, key: string) {
    const { room, memberIds, group } = await this.#open(userId, key);
    const [rows, balance, members, ticks] = await Promise.all([
      roomMessages(room.id, userId, {}),
      roomBalance(userId, room, group),
      memberProfiles(memberIds),
      receipts(room.id, userId, memberIds),
    ]);
    const hasMore = rows.length > PAGE;
    const page = hasMore ? rows.slice(1) : rows;
    const other =
      room.kind === "direct" ? members.find((m) => m.id !== userId) : undefined;
    return {
      room: {
        key: keyFor(room, userId),
        kind: room.kind,
        title: group?.name ?? other?.name ?? "Chat",
        subtitle: group
          ? `${members.length} members`
          : other
            ? `@${other.username}`
            : "",
        icon: group?.icon ?? null,
        color: group?.color ?? null,
        groupId: group?.id ?? null,
        /** Group splits live in the owner's books, so only they add them. */
        isOwner: group ? group.userId === userId : true,
        members,
      },
      balance,
      messages: await hydrateMessages(userId, page),
      hasMore,
      ...ticks,
    };
  }

  async messages(userId: number, key: string, query: MessagesQuery) {
    const { room, memberIds } = await this.#open(userId, key);
    const rows = await roomMessages(room.id, userId, query);
    const hasMore = query.after === undefined && rows.length > PAGE;
    return {
      messages: await hydrateMessages(userId, hasMore ? rows.slice(1) : rows),
      hasMore,
      ...(await receipts(room.id, userId, memberIds)),
    };
  }

  async send(userId: number, key: string, body: SendMessage) {
    if (!rateLimitService.hit(`chat:${userId}`, 60, 60_000))
      throw new AppError(429, "You're sending messages too fast");
    const { room } = await this.#open(userId, key);
    const text = body.body.trim();
    if (!text) throw new AppError(400, "Type a message");
    // A reply must point at a message in this same room; anything else
    // (gone, another room) just sends it without the quote.
    const replyToId = body.replyToId
      ? ((await inRoomQuery.execute({ id: body.replyToId, roomId: room.id }))
          ?.id ?? null)
      : null;
    const row = await postMessage(room, {
      senderId: userId,
      kind: "text",
      body: text,
      replyToId,
      clientId: body.clientId ?? null,
    });
    const [view] = await hydrateMessages(userId, [row]);
    return view!;
  }

  async markRead(userId: number, key: string, id: number) {
    const { room, memberIds } = await this.#open(userId, key);
    await markRead(room.id, userId, id);
    // Other members' ticks (with read receipts off only the grey
    // "delivered" can move, which reading implies).
    refreshRoom(
      room,
      memberIds.filter((m) => m !== userId),
    );
    chatHub.send(userId, { t: "rooms" });
  }

  /** My person for the other user of a direct chat, made (and tagged) when
   * missing, so a split can be added straight from the chat. */
  async personFor(userId: number, key: string) {
    const opened = await openRoom(userId, key);
    if (opened?.room.kind !== "direct") throw new AppError(404, NOT_FOUND);
    const otherId = opened.memberIds.find((m) => m !== userId)!;
    const found = await linkedPersonQuery.execute({
      userId,
      linkedUserId: otherId,
    });
    if (found) return found.id;
    const other = await db.query.usersTable.findFirst({
      where: { id: otherId },
      columns: { name: true },
    });
    const [made] = await db
      .insert(peopleTable)
      .values({ userId, name: other?.name ?? "Friend", linkedUserId: otherId })
      .onConflictDoNothing()
      .returning({ id: peopleTable.id });
    return made!.id;
  }

  /** Delete for everyone: the sender's own text messages only. */
  async deleteMessage(userId: number, id: number) {
    const [row] = await db
      .update(chatMessagesTable)
      .set({ deletedAt: new Date(), body: "" })
      .where(
        and(
          eq(chatMessagesTable.id, id),
          eq(chatMessagesTable.senderId, userId),
          eq(chatMessagesTable.kind, "text"),
        ),
      )
      .returning({ roomId: chatMessagesTable.roomId });
    if (!row) throw new AppError(404, MESSAGE_NOT_FOUND);
    const room = await db.query.chatRoomsTable.findFirst({
      where: { id: row.roomId },
    });
    if (room) refreshRoom(room, await roomMembers(room));
  }

  /** "Delete for me": hides any message (text, card or a deleted
   * placeholder) from this user's view only. Cards keep counting in
   * balances; hiding never touches money. */
  async hide(userId: number, id: number) {
    const room = await this.#memberRoomOf(userId, id);
    await db
      .insert(chatMessageHidesTable)
      .values({ messageId: id, userId })
      .onConflictDoNothing();
    this.#refreshOwn(userId, room);
  }

  /** Undo of "delete for me". */
  async unhide(userId: number, id: number) {
    const room = await this.#memberRoomOf(userId, id);
    await db
      .delete(chatMessageHidesTable)
      .where(
        and(
          eq(chatMessageHidesTable.messageId, id),
          eq(chatMessageHidesTable.userId, userId),
        ),
      );
    this.#refreshOwn(userId, room);
  }

  /** This user's other tabs and devices. */
  #refreshOwn(userId: number, room: SelectChatRoom) {
    chatHub.send(userId, { t: "refresh", key: keyFor(room, userId) });
    chatHub.send(userId, { t: "rooms" });
  }
}

export const chatService = new ChatService();
