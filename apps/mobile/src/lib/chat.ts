import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { AppState } from "react-native";
import { create } from "zustand";

import { api, call } from "./api";
import { queryClient as qc } from "./cache";
import { API_URL } from "./config";
import { onChatSent, useOutbox } from "./outbox";
import { currentToken, useSession } from "./session";

/**
 * Chat, same API and query keys as the web (`lib/chat/`): rooms and
 * messages live in the (persisted) query cache, a WebSocket at
 * `/api/chat/ws` only says "something changed" and the app pulls. Messages
 * are sent through the outbox, so they show at once and go out when online.
 */

export const roomsKey = ["chat", "rooms"] as const;
export const unreadKey = ["chat", "unread"] as const;
export const roomKey = (key: string) => ["chat", "room", key] as const;

const fetchRooms = () => call(api.chat.rooms.get());
export type ChatRoomItem = Awaited<ReturnType<typeof fetchRooms>>[number];
const fetchRoomRaw = (key: string) => call(api.chat.rooms({ key }).get());
export type RoomData = Awaited<ReturnType<typeof fetchRoomRaw>>;
export type ChatMessage = RoomData["messages"][number];

const time = (m: { createdAt: unknown }) =>
  new Date(String(m.createdAt)).getTime();

/** Merges messages by id, oldest first (a later copy wins). */
function merge(a: ChatMessage[], b: ChatMessage[]) {
  const byId = new Map<number, ChatMessage>();
  for (const m of a) byId.set(m.id, m);
  for (const m of b) byId.set(m.id, m);
  return [...byId.values()].sort((x, y) => time(x) - time(y) || x.id - y.id);
}

/** A refresh keeps older pages already scrolled back to. */
async function fetchRoom(key: string): Promise<RoomData> {
  const fresh = await fetchRoomRaw(key);
  const prev = qc.getQueryData<RoomData>(roomKey(key));
  const first = fresh.messages[0];
  if (!prev?.messages.length || !first) return fresh;
  const older = prev.messages.filter(
    (m) => time(m) < time(first) && !fresh.messages.some((f) => f.id === m.id),
  );
  return older.length
    ? {
        ...fresh,
        messages: merge(older, fresh.messages),
        hasMore: prev.hasMore,
      }
    : fresh;
}

export const useChatRooms = () =>
  useQuery({ queryKey: roomsKey, queryFn: fetchRooms });

/** The floating tab badge; also the "I'm here" check-in for presence. */
export const useChatUnread = () => {
  const token = useSession((s) => s.token);
  return useQuery({
    queryKey: unreadKey,
    queryFn: () => call(api.chat.unread.get()),
    refetchInterval: 60_000,
    enabled: !!token,
  });
};

/** A pending (queued) message, shaped like the server's. */
export type ShownMessage = ChatMessage & {
  _sync?: "pending" | "failed";
  _error?: string;
  /** A queued photo or PDF, still on this phone. */
  _local?: { uri: string; type: string; name: string };
};

/** The room with this device's unsent messages at the bottom. */
export function useChatRoom(key: string) {
  const live = useChatLive((s) => s.connected);
  const q = useQuery({
    queryKey: roomKey(key),
    queryFn: () => fetchRoom(key),
    // Without a live socket, look for new messages now and then.
    refetchInterval: live ? false : 15_000,
  });
  const ops = useOutbox((s) => s.ops);
  const pending = useMemo(
    () =>
      ops.flatMap((o) =>
        o.kind === "chat.send" && o.key === key
          ? [
              {
                id: o.tempId,
                kind: "text",
                body: o.body,
                mine: true,
                createdAt: o.at,
                senderName: null,
                replyTo: null,
                _sync: o.status,
                _error: o.error,
              } as unknown as ShownMessage,
            ]
          : o.kind === "chat.file" && o.key === key
            ? [
                {
                  id: o.tempId,
                  kind: "attachment",
                  body: "",
                  mine: true,
                  createdAt: o.at,
                  senderName: null,
                  replyTo: null,
                  attachment: null,
                  meta: {},
                  _local: { uri: o.uri, type: o.type, name: o.name },
                  _sync: o.status,
                  _error: o.error,
                } as unknown as ShownMessage,
              ]
            : [],
      ),
    [ops, key],
  );
  const messages = useMemo<ShownMessage[]>(
    () => [...(q.data?.messages ?? []), ...pending],
    [q.data?.messages, pending],
  );
  return { ...q, messages };
}

function patchRoom(key: string, fn: (d: RoomData) => RoomData) {
  qc.setQueryData<RoomData>(roomKey(key), (d) => (d ? fn(d) : d));
}

export function addMessages(key: string, msgs: ChatMessage[]) {
  patchRoom(key, (d) => ({ ...d, messages: merge(d.messages, msgs) }));
}

// A sent message lands in its room as soon as the server answers.
onChatSent((key, msg) => {
  addMessages(key, [msg as ChatMessage]);
  void qc.invalidateQueries({ queryKey: roomsKey });
});

/** Bills and payments moved money: the Split & share numbers too. */
export function refreshMoney(key?: string) {
  if (key) void qc.invalidateQueries({ queryKey: roomKey(key) });
  for (const k of ["people", "split-groups", "splits", "settlements"])
    void qc.invalidateQueries({ queryKey: [k] });
}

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

export async function fetchOlder(key: string) {
  const d = qc.getQueryData<RoomData>(roomKey(key));
  const before = d?.messages[0]?.id;
  if (!d || !before || !d.hasMore) return;
  const res = await call(
    api.chat.rooms({ key }).messages.get({ query: { before } }),
  );
  patchRoom(key, (x) => ({
    ...x,
    messages: merge(res.messages, x.messages),
    hasMore: res.hasMore,
  }));
}

const readSent = new Map<string, number>();
let readTimer: ReturnType<typeof setTimeout> | undefined;

/** Marks the room read up to `id`; the badges clear at once. */
export function markRead(key: string, id: number) {
  if (id <= 0 || (readSent.get(key) ?? 0) >= id) return;
  const was =
    qc.getQueryData<ChatRoomItem[]>(roomsKey)?.find((r) => r.key === key)
      ?.unread ?? 0;
  qc.setQueryData<ChatRoomItem[]>(roomsKey, (rooms) =>
    rooms?.map((r) => (r.key === key ? { ...r, unread: 0 } : r)),
  );
  qc.setQueryData<{ total: number; rooms: number; key: string | null }>(
    unreadKey,
    (u) => u && { ...u, total: Math.max(0, u.total - was) },
  );
  clearTimeout(readTimer);
  readTimer = setTimeout(() => {
    readSent.set(key, id);
    void call(api.chat.rooms({ key }).read.post({ id })).catch(() =>
      readSent.delete(key),
    );
  }, 600);
}

/** My person for the other user of a direct chat (made if missing). */
export const ensurePerson = (key: string) =>
  call(api.chat.rooms({ key }).person.post()).then((r) => r.personId);

export const hideMessage = (id: number) =>
  call(api.chat.messages({ id }).hide.post());
export const deleteMessage = (id: number) =>
  call(api.chat.messages({ id }).delete());

/* ── live socket ─────────────────────────────────────────────────────── */

type ServerEvent =
  | { t: "new"; key: string; id: number; from?: number | null }
  | { t: "refresh"; key: string }
  | { t: "typing"; key: string; userId: number; name: string; on: boolean }
  | { t: "pong" }
  | { t: "rooms" }
  | { t: "presence"; userId: number };

type Live = {
  connected: boolean;
  /** room key → userId → name, while they type. */
  typing: Record<string, Record<number, string>>;
};
export const useChatLive = create<Live>(() => ({
  connected: false,
  typing: {},
}));

const PING_EVERY = 20_000;
const DEAD_AFTER = 45_000;
const TYPING_TTL = 6_000;

let ws: WebSocket | null = null;
let retry = 1_000;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let pingTimer: ReturnType<typeof setInterval> | undefined;
let lastHeard = 0;
const typingTimers = new Map<string, ReturnType<typeof setTimeout>>();

function setTyper(key: string, userId: number, name: string | null) {
  const tk = `${key}:${userId}`;
  clearTimeout(typingTimers.get(tk));
  useChatLive.setState((s) => {
    const room = { ...s.typing[key] };
    if (name) room[userId] = name;
    else delete room[userId];
    return { typing: { ...s.typing, [key]: room } };
  });
  if (name)
    typingTimers.set(
      tk,
      setTimeout(() => setTyper(key, userId, null), TYPING_TTL),
    );
}

function onEvent(e: ServerEvent) {
  if (e.t === "pong") return;
  if (e.t === "presence") return;
  if (e.t === "typing") {
    setTyper(e.key, e.userId, e.on ? e.name : null);
    return;
  }
  if (e.t === "new") {
    if (e.from) setTyper(e.key, e.from, null);
    if (qc.getQueryData(roomKey(e.key)))
      void fetchNewer(e.key).catch(() =>
        qc.invalidateQueries({ queryKey: roomKey(e.key) }),
      );
    // A chat not opened here yet: it may be a bill or a payment to confirm.
    else refreshMoney();
  }
  if (e.t === "refresh") refreshMoney(e.key);
  void qc.invalidateQueries({ queryKey: roomsKey });
  void qc.invalidateQueries({ queryKey: unreadKey });
}

function lost(sock: WebSocket) {
  if (ws !== sock) return;
  ws = null;
  sock.onclose = sock.onmessage = sock.onopen = sock.onerror = null;
  try {
    sock.close();
  } catch {
    /* already gone */
  }
  clearInterval(pingTimer);
  useChatLive.setState({ connected: false, typing: {} });
  if (!wanted()) return;
  clearTimeout(retryTimer);
  retryTimer = setTimeout(connect, retry);
  retry = Math.min(retry * 2, 30_000);
}

const wanted = () => !!currentToken() && AppState.currentState === "active";

/** React Native's constructor (the DOM typings don't have the options). */
type RNWebSocket = new (
  url: string,
  protocols: string[] | null,
  options: { headers: Record<string, string> },
) => WebSocket;

function connect() {
  if (ws || !wanted()) return;
  const url = `${API_URL.replace(/^http/, "ws")}/api/chat/ws`;
  // React Native's WebSocket takes headers: the same Bearer token as HTTP.
  const sock = new (WebSocket as unknown as RNWebSocket)(url, null, {
    headers: { authorization: `Bearer ${currentToken()}` },
  });
  ws = sock;
  sock.onopen = () => {
    retry = 1_000;
    lastHeard = Date.now();
    useChatLive.setState({ connected: true });
    clearInterval(pingTimer);
    pingTimer = setInterval(() => {
      if (Date.now() - lastHeard > DEAD_AFTER) return lost(sock);
      sock.send(JSON.stringify({ t: "ping" }));
    }, PING_EVERY);
    // Whatever happened while we weren't listening.
    void qc.invalidateQueries({ queryKey: ["chat"] });
  };
  sock.onmessage = (m) => {
    lastHeard = Date.now();
    try {
      onEvent(JSON.parse(String(m.data)) as ServerEvent);
    } catch {
      /* not ours */
    }
  };
  sock.onclose = () => lost(sock);
  sock.onerror = () => lost(sock);
}

function disconnect() {
  clearTimeout(retryTimer);
  if (ws) {
    const s = ws;
    ws = null;
    s.onclose = s.onmessage = s.onopen = s.onerror = null;
    s.close();
  }
  clearInterval(pingTimer);
  useChatLive.setState({ connected: false, typing: {} });
}

/** Keeps the socket open while signed in and the app is in front. */
export function useChatSocket(signedIn: boolean) {
  useEffect(() => {
    if (!signedIn) {
      disconnect();
      return;
    }
    connect();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") connect();
      else disconnect();
    });
    return () => {
      sub.remove();
      disconnect();
    };
  }, [signedIn]);
}

let myTyping: { key: string; at: number } | null = null;
let idleTimer: ReturnType<typeof setTimeout> | undefined;

/** Call on every keystroke: says "typing" (repeated every 2.5 s) and
 * "stopped" after 3 s idle or an empty box. */
export function typingInput(key: string, text: string) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  if (!text) return stopTyping();
  const now = Date.now();
  if (!myTyping || myTyping.key !== key || now - myTyping.at > 2_500) {
    ws.send(JSON.stringify({ t: "typing", key, on: true }));
    myTyping = { key, at: now };
  }
  clearTimeout(idleTimer);
  idleTimer = setTimeout(stopTyping, 3_000);
}

export function stopTyping() {
  clearTimeout(idleTimer);
  if (!myTyping) return;
  if (ws?.readyState === WebSocket.OPEN)
    ws.send(JSON.stringify({ t: "typing", key: myTyping.key, on: false }));
  myTyping = null;
}
