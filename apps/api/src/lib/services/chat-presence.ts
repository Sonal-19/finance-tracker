import { and, eq, inArray, or, sql } from "drizzle-orm";
import { db } from "$/db";
import {
  chatMessageHidesTable,
  chatMessagesTable,
  chatPresenceTable,
  chatReadsTable,
  chatRoomsTable,
  peopleTable,
  type SelectChatRoom,
  splitGroupMembersTable,
  splitGroupsTable,
} from "$/db/schema";
import { chatHub } from "./chat-hub";
import { userConfigService } from "./user-config-service";

// Online / last seen, delivered and read receipts for the chat module.
// "Online" lives in memory (chat-hub.ts); last seen is saved to
// `chat_presence` at most once a minute per user and when they leave. Both
// privacy switches work both ways, like WhatsApp: whoever hides theirs
// doesn't see anyone else's either.

const SAVE_EVERY_MS = 60_000;
const saved = new Map<number, number>();

async function saveLastSeen(userId: number, force = false) {
  const now = Date.now();
  if (!force && now - (saved.get(userId) ?? 0) < SAVE_EVERY_MS) return;
  saved.set(userId, now);
  const at = new Date(now);
  await db
    .insert(chatPresenceTable)
    .values({ userId, lastSeenAt: at })
    .onConflictDoUpdate({
      target: chatPresenceTable.userId,
      set: { lastSeenAt: at },
    });
}

const showsPresence = async (userId: number) =>
  (await userConfigService.get(userId)).CHAT.PRESENCE === "shown";
const showsReceipts = async (userId: number) =>
  (await userConfigService.get(userId)).CHAT.READ_RECEIPTS === "shown";

/** An open tab checked in (the unread check, or a chat socket). */
export function touchPresence(userId: number) {
  chatHub.beat(userId);
  void saveLastSeen(userId).catch(() => {});
}

/** A chat socket closed: they were here just now. */
export function socketClosed(userId: number) {
  chatHub.beat(userId);
  void saveLastSeen(userId, true).catch(() => {});
}

/** Everyone with a direct chat with this user. */
async function directPartners(userId: number) {
  const rows = await db
    .select({ lo: chatRoomsTable.userLo, hi: chatRoomsTable.userHi })
    .from(chatRoomsTable)
    .where(
      or(eq(chatRoomsTable.userLo, userId), eq(chatRoomsTable.userHi, userId)),
    );
  return rows.map((r) => (r.lo === userId ? r.hi! : r.lo!));
}

/** Tells partners with a chat screen open that this user just came online
 * (call before adding their socket / beat, so `wasHere` is the old state). */
export async function announceOnline(userId: number, wasHere: boolean) {
  if (wasHere || !(await showsPresence(userId))) return;
  for (const p of await directPartners(userId))
    if (chatHub.online(p) && (await showsPresence(p)))
      chatHub.send(p, { t: "presence", userId });
}

export type Presence = { id: number; online: boolean; lastSeenAt: Date | null };

/** Online / last seen of `ids` as `viewerId` may see them (hidden ones,
 * and everyone when the viewer hides their own, are left out). */
export async function presenceOf(
  viewerId: number,
  ids: number[],
): Promise<Presence[]> {
  const others = ids.filter((id) => id !== viewerId);
  if (!others.length || !(await showsPresence(viewerId))) return [];
  const visible: number[] = [];
  for (const id of others) if (await showsPresence(id)) visible.push(id);
  if (!visible.length) return [];
  const away = visible.filter((id) => !chatHub.present(id));
  const seen = away.length
    ? await db
        .select()
        .from(chatPresenceTable)
        .where(inArray(chatPresenceTable.userId, away))
    : [];
  return visible.map((id) => {
    const online = chatHub.present(id);
    return {
      id,
      online,
      lastSeenAt: online
        ? null
        : (seen.find((s) => s.userId === id)?.lastSeenAt ?? null),
    };
  });
}

/** Whether each of `ids` shows as online to the viewer (for the room list). */
export async function onlineSet(viewerId: number, ids: number[]) {
  const out = new Set<number>();
  if (!ids.length || !(await showsPresence(viewerId))) return out;
  for (const id of ids)
    if (chatHub.present(id) && (await showsPresence(id))) out.add(id);
  return out;
}

/* ============================ receipts ============================ */

/**
 * Up to which message every other member has (a) got it on a device and
 * (b) read it, as the viewer may see: read receipts count only between
 * people who both show them. 0 = none.
 */
export async function receipts(
  roomId: number,
  viewerId: number,
  memberIds: number[],
) {
  const others = memberIds.filter((m) => m !== viewerId);
  if (!others.length) return { delivered: 0, seen: 0 };
  const rows = await db
    .select({
      userId: chatReadsTable.userId,
      read: chatReadsTable.lastReadId,
      delivered: chatReadsTable.deliveredId,
    })
    .from(chatReadsTable)
    .where(
      and(
        eq(chatReadsTable.roomId, roomId),
        inArray(chatReadsTable.userId, others),
      ),
    );
  const of = (id: number) => rows.find((r) => r.userId === id);
  const delivered = Math.min(
    ...others.map((id) => {
      const r = of(id);
      return r ? Math.max(Number(r.read), Number(r.delivered)) : 0;
    }),
  );
  let seen = 0;
  if (await showsReceipts(viewerId)) {
    const sharing: number[] = [];
    for (const id of others) if (await showsReceipts(id)) sharing.push(id);
    if (sharing.length)
      seen = Math.min(...sharing.map((id) => Number(of(id)?.read ?? 0)));
  }
  return { delivered, seen };
}

/** Marks rooms delivered to `userId` up to the given ids; returns the rooms
 * where that moved, so their senders can be told. */
export async function markDelivered(
  userId: number,
  upTo: { roomId: number; id: number }[],
) {
  if (!upTo.length) return [] as number[];
  const moved = await db
    .insert(chatReadsTable)
    .values(
      upTo.map((u) => ({
        roomId: u.roomId,
        userId,
        lastReadId: 0,
        deliveredId: u.id,
      })),
    )
    .onConflictDoUpdate({
      target: [chatReadsTable.roomId, chatReadsTable.userId],
      set: {
        deliveredId: sql`greatest(${chatReadsTable.deliveredId}, excluded.delivered_id)`,
      },
      setWhere: sql`${chatReadsTable.deliveredId} < excluded.delivered_id and ${chatReadsTable.lastReadId} < excluded.delivered_id`,
    })
    .returning({ roomId: chatReadsTable.roomId });
  return moved.map((m) => m.roomId);
}

/* ============================ unread ============================ */

/** Rooms with messages this user hasn't read, newest first: the floating
 * "new messages" button. Cheap enough to run every minute per open tab. */
/** Messages `viewerId` hasn't deleted for themselves ("delete for me").
 * Spelled with the table name: drizzle drops the prefix inside sql`` in a
 * single-table select, which would bind the subquery's own column. */
export const notHiddenFor = (viewerId: number) =>
  sql`not exists (select 1 from ${chatMessageHidesTable} h where h.message_id = "chat_messages"."id" and h.user_id = ${viewerId})`;

export async function unreadSummary(userId: number) {
  const R = chatRoomsTable;
  const M = chatMessagesTable;
  const C = chatReadsTable;
  const rows = await db
    .select({
      room: R,
      n: sql<number>`count(*)::int`,
      maxId: sql<number>`max(${M.id})`,
      lastAt: sql<string>`max(${M.createdAt})`,
    })
    .from(R)
    .innerJoin(M, eq(M.roomId, R.id))
    .leftJoin(C, and(eq(C.roomId, R.id), eq(C.userId, userId)))
    .where(
      and(
        or(
          eq(R.userLo, userId),
          eq(R.userHi, userId),
          sql`${R.groupId} in (select g.id from ${splitGroupsTable} g where g.user_id = ${userId}
            union select m.group_id from ${splitGroupMembersTable} m join ${peopleTable} p on p.id = m.person_id where p.linked_user_id = ${userId})`,
        ),
        sql`${M.id} > coalesce(${C.lastReadId}, 0)`,
        sql`${M.senderId} is distinct from ${userId}`,
        notHiddenFor(userId),
      ),
    )
    .groupBy(R.id)
    .orderBy(sql`max(${M.createdAt}) desc`);
  return rows.map((r) => ({
    room: r.room as SelectChatRoom,
    n: r.n,
    maxId: Number(r.maxId),
  }));
}
