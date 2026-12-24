import { db } from "$/db";
import {
  chatMessagesTable,
  chatRoomsTable,
  type SelectChatRoom,
} from "$/db/schema";
import { eq } from "drizzle-orm";

import {
  directSettlementsQuery,
  directSplitsQuery,
  groupSettlementsQuery,
  groupSplitsQuery,
  ownedSplitQuery,
  splitLinkedUsersQuery,
} from "./queries";
import {
  canDirect,
  findDirect,
  findGroup,
  groupInfo,
  parseKey,
  settlementParties,
} from "./rooms";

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

async function backfill(room: SelectChatRoom) {
  const pair = { lo: room.userLo!, hi: room.userHi! };
  const [splits, settlements] =
    room.kind === "group"
      ? await Promise.all([
          groupSplitsQuery.execute({ groupId: room.groupId! }),
          groupSettlementsQuery.execute({ groupId: room.groupId! }),
        ])
      : await Promise.all([
          directSplitsQuery.execute(pair),
          directSettlementsQuery.execute(pair),
        ]);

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
      meta: { amount: s.amount, from: p.from, to: p.to, status: s.status },
      createdAt: s.createdAt,
    });
  }
  if (!rows.length) return;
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

export async function splitRooms(ownerId: number, splitId: number) {
  const [split] = await ownedSplitQuery.execute({ splitId, ownerId });
  if (!split) return [];
  if (split.groupId) {
    const info = await groupInfo(split.groupId);
    if (!info || info.memberIds.length < 2) return [];
    return [await ensureGroup(split.groupId)];
  }
  const linked = await splitLinkedUsersQuery.execute({
    splitId,
    payer: split.payer,
  });
  const rooms: SelectChatRoom[] = [];
  for (const l of linked)
    if (l.userId && l.userId !== ownerId)
      rooms.push(await ensureDirect(ownerId, l.userId));
  return rooms;
}
