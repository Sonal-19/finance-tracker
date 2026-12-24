import { type SelectChatRoom, settlementsTable } from "$/db/schema";
import { chatHub } from "$/lib/services/chat-hub";

import {
  directRoomQuery,
  groupLinkedUsersQuery,
  groupQuery,
  groupRoomQuery,
  pairBlockQuery,
  pairLinkQuery,
  personPartyQuery,
  userNameQuery,
} from "./queries";

export type RoomRef =
  { kind: "direct"; otherId: number } | { kind: "group"; groupId: number };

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

export async function groupInfo(groupId: number) {
  const [group] = await groupQuery.execute({ groupId });
  if (!group) return null;
  const linked = await groupLinkedUsersQuery.execute({ groupId });
  const memberIds = [
    ...new Set([group.userId, ...linked.map((l) => l.userId!)]),
  ];
  return { group, memberIds };
}

export async function canDirect(a: number, b: number) {
  if (a === b) return false;
  const [link] = await pairLinkQuery.execute({ a, b });
  if (!link) return false;
  const [block] = await pairBlockQuery.execute({ a, b });
  return !block;
}

export async function roomMembers(room: SelectChatRoom) {
  if (room.kind === "direct") return [room.userLo!, room.userHi!];
  return (await groupInfo(room.groupId!))?.memberIds ?? [];
}

export async function findDirect(a: number, b: number) {
  const [lo, hi] = a < b ? [a, b] : [b, a];
  const [room] = await directRoomQuery.execute({ lo, hi });
  return room ?? null;
}

export async function findGroup(groupId: number) {
  const [room] = await groupRoomQuery.execute({ groupId });
  return room ?? null;
}

type Who = { userId: number | null; name: string };

export async function settlementParties(
  s: typeof settlementsTable.$inferSelect,
) {
  const [[row], [owner]] = await Promise.all([
    personPartyQuery.execute({ personId: s.personId }),
    userNameQuery.execute({ id: s.userId }),
  ]);
  const person: Who = {
    userId: row?.linked ?? null,
    name: row?.linkedName ?? row?.personName ?? "Someone",
  };
  const me: Who = { userId: s.userId, name: owner?.name ?? "Someone" };
  return s.direction === "received"
    ? { from: person, to: me, linked: row?.linked ?? null }
    : { from: me, to: person, linked: row?.linked ?? null };
}

export function refreshRoom(room: SelectChatRoom, memberIds: number[]) {
  for (const m of memberIds)
    chatHub.send(m, { t: "refresh", key: keyFor(room, m) });
}
