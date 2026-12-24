import { chatHub, type TypingTarget } from "$/lib/services/chat-hub";

import { findDirect, findGroup, keyFor, parseKey, roomMembers } from "./rooms";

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
