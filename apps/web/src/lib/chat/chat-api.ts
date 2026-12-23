import { useQuery } from "@tanstack/react-query";

import { queryClient as qc } from "@/integrations/tanstack-query/root-provider";
import { api, call } from "@/lib/api";

// The chat module's data layer. Only the lazy /chat routes import this
// folder, so none of it is in the main bundle. Rooms and messages sit in the
// TanStack Query cache like everything else, which is saved to IndexedDB:
// a chat opens instantly with its last messages, online or not.

export const fetchRooms = () => call(api.chat.rooms.get());
export type ChatRoomItem = Awaited<ReturnType<typeof fetchRooms>>[number];

const fetchRoomRaw = (key: string) => call(api.chat.rooms({ key }).get());
export type RoomData = Awaited<ReturnType<typeof fetchRoomRaw>>;
export type ChatMessage = RoomData["messages"][number];
export type SplitCard = NonNullable<ChatMessage["split"]>;
/** The quoted original a reply shows (also kept on an unsent reply). */
export type ChatQuote = NonNullable<ChatMessage["replyTo"]>;
export type RoomBalance = RoomData["balance"];

export const roomsKey = ["chat", "rooms"] as const;
/** Same key as hooks/use-chat-unread.ts (main bundle; not imported here). */
export const unreadKey = ["chat", "unread"] as const;
export const presenceKey = (key: string) => ["chat", "presence", key] as const;
export const roomKey = (key: string) => ["chat", "room", key] as const;

/** Merges messages by id, oldest first (a later copy wins). */
function mergeMessages(a: ChatMessage[], b: ChatMessage[]) {
  const byId = new Map<number, ChatMessage>();
  for (const m of a) byId.set(m.id, m);
  for (const m of b) byId.set(m.id, m);
  return [...byId.values()].sort(
    (x, y) =>
      new Date(x.createdAt).getTime() - new Date(y.createdAt).getTime() ||
      x.id - y.id,
  );
}

/** A full refresh keeps older pages the user already scrolled back to. */
async function fetchRoom(key: string): Promise<RoomData> {
  const fresh = await fetchRoomRaw(key);
  const prev = qc.getQueryData<RoomData>(roomKey(key));
  if (!prev?.messages.length || !fresh.messages.length) return fresh;
  const first = fresh.messages[0]!;
  const older = prev.messages.filter(
    (m) =>
      new Date(m.createdAt).getTime() < new Date(first.createdAt).getTime() &&
      !fresh.messages.some((f) => f.id === m.id),
  );
  if (!older.length) return fresh;
  return {
    ...fresh,
    messages: mergeMessages(older, fresh.messages),
    hasMore: prev.hasMore,
  };
}

export function useChatRooms() {
  return useQuery({ queryKey: roomsKey, queryFn: fetchRooms });
}

export function useChatRoom(key: string, polling: boolean) {
  return useQuery({
    queryKey: roomKey(key),
    queryFn: () => fetchRoom(key),
    // Without a live socket, look for new messages now and then.
    refetchInterval: polling ? 15_000 : false,
  });
}

const fetchPresence = (key: string) =>
  call(api.chat.rooms({ key }).presence.get());
export type MemberPresence = Awaited<ReturnType<typeof fetchPresence>>[number];

/** Online / last seen of the room's other members while it's open (empty
 * when either side hides it). Refreshed every 30 s and on a socket ping. */
export function useRoomPresence(key: string) {
  return useQuery({
    queryKey: presenceKey(key),
    queryFn: () => fetchPresence(key),
    refetchInterval: 30_000,
    gcTime: 60_000,
  });
}

export function patchRoom(key: string, fn: (d: RoomData) => RoomData) {
  qc.setQueryData<RoomData>(roomKey(key), (d) => (d ? fn(d) : d));
}

/** Adds messages the server confirmed (sent by me, or pulled after a ping). */
export function addMessages(key: string, msgs: ChatMessage[]) {
  patchRoom(key, (d) => ({ ...d, messages: mergeMessages(d.messages, msgs) }));
}

/** Pulls what arrived after the newest message this device has. A bill or
 * payment card means money moved: the room's balance and the Split & share
 * screens are refetched too, so every number agrees. */
export async function fetchNewer(key: string) {
  const d = qc.getQueryData<RoomData>(roomKey(key));
  if (!d) return;
  const after = d.messages.reduce((a, m) => Math.max(a, m.id), 0);
  const res = await call(
    api.chat.rooms({ key }).messages.get({ query: { after } }),
  );
  addMessages(key, res.messages);
  patchRoom(key, (x) => ({ ...x, seen: res.seen, delivered: res.delivered }));
  if (res.messages.some((m) => m.kind === "split" || m.kind === "settlement"))
    refreshMoney(key);
}

/** The room (its balance) and the Split & share data (people, groups,
 * bills, summary). Query keys only: nothing from the main bundle imported. */
export function refreshMoney(key?: string) {
  if (key) void qc.invalidateQueries({ queryKey: roomKey(key) });
  for (const k of ["people", "split-groups", "splits", "settlements"])
    void qc.invalidateQueries({ queryKey: [k] });
}

export async function fetchOlder(key: string) {
  const d = qc.getQueryData<RoomData>(roomKey(key));
  const before = d?.messages[0]?.id;
  if (!d || !before) return;
  const res = await call(
    api.chat.rooms({ key }).messages.get({ query: { before } }),
  );
  patchRoom(key, (x) => ({
    ...x,
    messages: mergeMessages(res.messages, x.messages),
    hasMore: res.hasMore,
  }));
}

const readTimers = new Map<string, ReturnType<typeof setTimeout>>();
const readSent = new Map<string, number>();

/** Marks the room read up to `id` (debounced; unread badge clears at once). */
export function markRead(key: string, id: number) {
  if (id <= 0 || (readSent.get(key) ?? 0) >= id) return;
  const was =
    qc.getQueryData<ChatRoomItem[]>(roomsKey)?.find((r) => r.key === key)
      ?.unread ?? 0;
  qc.setQueryData<ChatRoomItem[]>(roomsKey, (rooms) =>
    rooms?.map((r) => (r.key === key ? { ...r, unread: 0 } : r)),
  );
  // The floating button must not come back with this room's count.
  qc.setQueryData<{ total: number; rooms: number; key: string | null }>(
    unreadKey,
    (u) =>
      u && {
        total: Math.max(0, u.total - was),
        rooms: Math.max(0, u.rooms - (was ? 1 : 0)),
        key: u.key === key ? null : u.key,
      },
  );
  void qc.invalidateQueries({ queryKey: unreadKey });
  clearTimeout(readTimers.get(key));
  readTimers.set(
    key,
    setTimeout(() => {
      readSent.set(key, id);
      void call(api.chat.rooms({ key }).read.post({ id })).catch(() => {
        readSent.delete(key);
      });
    }, 600),
  );
}

/** My person for the other user of a direct chat (made if missing). */
export const ensurePerson = (key: string) =>
  call(api.chat.rooms({ key }).person.post()).then((r) => r.personId);

/** Delete for everyone (my own text messages). */
export const deleteMessage = (id: number) =>
  call(api.chat.messages({ id }).delete());

/** Delete for me: any message, from my view only. */
export const hideMessage = (id: number) =>
  call(api.chat.messages({ id }).hide.post());
export const unhideMessage = (id: number) =>
  call(api.chat.messages({ id }).hide.delete());
