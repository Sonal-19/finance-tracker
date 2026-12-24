import { useEffect } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";

import { queryClient as qc } from "@/integrations/tanstack-query/root-provider";
import { api, ApiError, call } from "@/lib/api";
import { CHAT_OUTBOX_KEY, idbStorage } from "@/lib/offline/idb";
import { useAuthStore } from "@/stores/auth-store";

import {
  addMessages,
  type ChatMessage,
  type ChatQuote,
  fetchNewer,
  patchRoom,
  presenceKey,
  refreshMoney,
  roomKey,
  roomsKey,
  unreadKey,
} from "./chat-api";

export type ChatOp = {
  id: string;
  key: string;
  at: string;
  status: "pending" | "failed";
  error?: string;
} & (
  | { kind: "msg"; body: string; reply?: ChatQuote }
  | { kind: "dispute"; splitId: number; reason: string }
  | { kind: "withdraw"; splitId: number }
  | { kind: "resolve"; splitId: number; userId: number }
);
type NewOp = ChatOp extends infer T
  ? T extends ChatOp
    ? Omit<T, "id" | "at" | "status" | "error">
    : never
  : never;

interface ChatOutbox {
  ops: ChatOp[];
  ownerId: number | null;
  hydrated: boolean;
}

export const useChatOutbox = create<ChatOutbox>()(
  persist((): ChatOutbox => ({ ops: [], ownerId: null, hydrated: false }), {
    name: CHAT_OUTBOX_KEY,
    storage: idbStorage(),
    partialize: (s) => ({ ops: s.ops, ownerId: s.ownerId }) as ChatOutbox,
    onRehydrateStorage: () => () => {
      useChatOutbox.setState({ hydrated: true });
      claim();
      void flushChat();
    },
  }),
);

const uid = () => useAuthStore.getState().user?.id ?? null;

function claim() {
  const me = uid();
  const { ownerId } = useChatOutbox.getState();
  if (me && ownerId !== me) useChatOutbox.setState({ ops: [], ownerId: me });
}

export function enqueue(op: NewOp) {
  claim();
  const full = {
    ...op,
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    status: "pending",
  } as ChatOp;
  useChatOutbox.setState((s) => ({ ops: [...s.ops, full] }));
  void flushChat();
  return full;
}

const setOp = (id: string, patch: Partial<ChatOp>) =>
  useChatOutbox.setState((s) => ({
    ops: s.ops.map((o) => (o.id === id ? ({ ...o, ...patch } as ChatOp) : o)),
  }));
const dropOp = (id: string) =>
  useChatOutbox.setState((s) => ({ ops: s.ops.filter((o) => o.id !== id) }));

export const retryOp = (id: string) => {
  setOp(id, { status: "pending", error: undefined });
  void flushChat();
};
export const discardOp = (id: string) => {
  const op = useChatOutbox.getState().ops.find((o) => o.id === id);
  dropOp(id);
  if (op && op.kind !== "msg")
    void qc.invalidateQueries({ queryKey: roomKey(op.key) });
};

async function send(op: ChatOp) {
  switch (op.kind) {
    case "msg": {
      const m = await call(
        api.chat.rooms({ key: op.key }).messages.post({
          body: op.body,
          clientId: op.id,
          replyToId: op.reply?.id,
        }),
      );
      addMessages(op.key, [m as ChatMessage]);
      return;
    }
    case "dispute":
      await call(
        api.chat.splits({ id: op.splitId }).dispute.post({ reason: op.reason }),
      );
      break;
    case "withdraw":
      await call(api.chat.splits({ id: op.splitId }).dispute.withdraw.post());
      break;
    case "resolve":
      await call(
        api.chat
          .splits({ id: op.splitId })
          .disputes({ userId: op.userId })
          .resolve.post(),
      );
      break;
  }
  await qc.invalidateQueries({ queryKey: roomKey(op.key) });
}

let flushing = false;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let backoff = 1000;

export async function flushChat() {
  if (flushing || !useChatOutbox.getState().hydrated || !uid()) return;
  flushing = true;
  try {
    for (;;) {
      const op = useChatOutbox
        .getState()
        .ops.find((o) => o.status === "pending");
      if (!op) break;
      try {
        await send(op);
        dropOp(op.id);
        backoff = 1000;
      } catch (e) {
        if (e instanceof ApiError && !e.isNetwork && e.status !== 429) {
          setOp(op.id, { status: "failed", error: e.message });
          continue;
        }
        clearTimeout(retryTimer);
        retryTimer = setTimeout(() => void flushChat(), backoff);
        backoff = Math.min(backoff * 2, 30_000);
        break;
      }
    }
  } finally {
    flushing = false;
  }
  void qc.invalidateQueries({ queryKey: roomsKey });
}

if (typeof window !== "undefined")
  window.addEventListener("online", () => void flushChat());

type ServerEvent =
  | { t: "new"; key: string; id: number; from?: number | null }
  | { t: "refresh"; key: string }
  | { t: "typing"; key: string; userId: number; name: string; on: boolean }
  | { t: "rooms" }
  | { t: "presence"; userId: number }
  | { t: "pong" };

export type Typer = { name: string; until: number };

interface Live {
  connected: boolean;
  typing: Record<string, Record<number, Typer>>;
}
export const useChatLive = create<Live>(() => ({
  connected: false,
  typing: {},
}));

const TYPING_TTL = 6000;
const TYPING_BEAT = 2500;
const TYPING_IDLE = 3000;

let pruneTimer: ReturnType<typeof setInterval> | undefined;

function prune() {
  const now = Date.now();
  const cur = useChatLive.getState().typing;
  let changed = false;
  const next: Live["typing"] = {};
  for (const [key, room] of Object.entries(cur)) {
    const kept: Record<number, Typer> = {};
    for (const [id, t] of Object.entries(room))
      if (t.until > now) kept[Number(id)] = t;
      else changed = true;
    if (Object.keys(kept).length) next[key] = kept;
    else changed = true;
  }
  if (changed) useChatLive.setState({ typing: next });
  if (!Object.keys(next).length) {
    clearInterval(pruneTimer);
    pruneTimer = undefined;
  }
}

function setTyper(key: string, userId: number, typer: Typer | null) {
  useChatLive.setState((s) => {
    const room = { ...s.typing[key] };
    if (typer) room[userId] = typer;
    else if (!(userId in room)) return s;
    else delete room[userId];
    const typing = { ...s.typing };
    if (Object.keys(room).length) typing[key] = room;
    else delete typing[key];
    return { typing };
  });
  if (typer && !pruneTimer) pruneTimer = setInterval(prune, 1000);
}

let ws: WebSocket | null = null;
let users = 0;
let wsRetry = 1000;
let wsTimer: ReturnType<typeof setTimeout> | undefined;
const PING_EVERY = 20_000;
const DEAD_AFTER = 45_000;
let lastHeard = 0;
let pingTimer: ReturnType<typeof setInterval> | undefined;

function onEvent(e: ServerEvent) {
  if (e.t === "presence") {
    void qc.invalidateQueries({ queryKey: presenceKey(`u${e.userId}`) });
    qc.setQueryData<{ userId: number | null; online: boolean }[]>(
      roomsKey,
      (rooms) =>
        rooms?.map((r) => (r.userId === e.userId ? { ...r, online: true } : r)),
    );
    return;
  }
  if (e.t === "pong") return;
  if (e.t === "typing") {
    setTyper(
      e.key,
      e.userId,
      e.on ? { name: e.name, until: Date.now() + TYPING_TTL } : null,
    );
    return;
  }
  if (e.t === "new") {
    if (e.from) setTyper(e.key, e.from, null);
    if (qc.getQueryData(roomKey(e.key)))
      void fetchNewer(e.key).catch(() =>
        qc.invalidateQueries({ queryKey: roomKey(e.key) }),
      );
    else refreshMoney();
  }
  if (e.t === "refresh") refreshMoney(e.key);
  void qc.invalidateQueries({ queryKey: roomsKey });
  void qc.invalidateQueries({ queryKey: unreadKey });
}

function sendRaw(msg: object) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return false;
  ws.send(JSON.stringify(msg));
  return true;
}

function lost(sock: WebSocket) {
  if (ws !== sock) return;
  ws = null;
  sock.onclose = sock.onmessage = sock.onopen = null;
  try {
    sock.close();
  } catch {
    /* already gone */
  }
  clearInterval(pingTimer);
  myTyping = null;
  useChatLive.setState({ connected: false, typing: {} });
  if (!users) return;
  clearTimeout(wsTimer);
  wsTimer = setTimeout(connect, wsRetry);
  wsRetry = Math.min(wsRetry * 2, 30_000);
}

function connect() {
  if (ws || !users) return;
  const proto = location.protocol === "https:" ? "wss" : "ws";
  const sock = new WebSocket(`${proto}://${location.host}/api/chat/ws`);
  ws = sock;
  sock.onopen = () => {
    wsRetry = 1000;
    lastHeard = Date.now();
    useChatLive.setState({ connected: true });
    clearInterval(pingTimer);
    pingTimer = setInterval(() => {
      if (Date.now() - lastHeard > DEAD_AFTER) lost(sock);
      else sendRaw({ t: "ping" });
    }, PING_EVERY);
    void qc.invalidateQueries({ queryKey: ["chat"] });
    void flushChat();
  };
  sock.onmessage = (m) => {
    lastHeard = Date.now();
    try {
      onEvent(JSON.parse(String(m.data)) as ServerEvent);
    } catch {
      /* ignore malformed */
    }
  };
  sock.onclose = () => lost(sock);
}

function checkAlive() {
  if (!users) return;
  if (!ws) {
    wsRetry = 1000;
    clearTimeout(wsTimer);
    connect();
    return;
  }
  if (ws.readyState !== WebSocket.OPEN) return;
  const sock = ws;
  const asked = Date.now();
  sendRaw({ t: "ping" });
  setTimeout(() => {
    if (ws === sock && lastHeard < asked) {
      wsRetry = 1000;
      lost(sock);
    }
  }, 4000);
}

export function useChatSocket() {
  useEffect(() => {
    users++;
    connect();
    const wake = () => {
      if (document.visibilityState === "visible") checkAlive();
      else stopTyping();
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      users--;
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      if (!users) {
        stopTyping();
        clearTimeout(wsTimer);
        const sock = ws;
        if (sock) {
          lost(sock);
          clearTimeout(wsTimer);
        }
      }
    };
  }, []);
}

let myTyping: { key: string; sentAt: number } | null = null;
let idleTimer: ReturnType<typeof setTimeout> | undefined;

export function typingInput(key: string, hasText: boolean) {
  if (!hasText) return stopTyping();
  if (myTyping && myTyping.key !== key) stopTyping();
  const now = Date.now();
  if (
    (!myTyping || now - myTyping.sentAt >= TYPING_BEAT) &&
    sendRaw({ t: "typing", key, on: true })
  )
    myTyping = { key, sentAt: now };
  clearTimeout(idleTimer);
  idleTimer = setTimeout(stopTyping, TYPING_IDLE);
}

export function stopTyping() {
  clearTimeout(idleTimer);
  if (!myTyping) return;
  sendRaw({ t: "typing", key: myTyping.key, on: false });
  myTyping = null;
}

export function pendingDispute(ops: ChatOp[], splitId: number) {
  let state: "open" | "withdrawn" | null = null;
  for (const o of ops) {
    if (o.kind === "dispute" && o.splitId === splitId) state = "open";
    if (o.kind === "withdraw" && o.splitId === splitId) state = "withdrawn";
  }
  return state;
}

export const pendingResolves = (ops: ChatOp[], splitId: number) =>
  new Set(
    ops
      .filter((o) => o.kind === "resolve" && o.splitId === splitId)
      .map((o) => (o as { userId: number }).userId),
  );

export function touchRoom(key: string) {
  patchRoom(key, (d) => ({ ...d }));
}
