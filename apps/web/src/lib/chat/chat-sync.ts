import { useEffect } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { queryClient as qc } from "@/integrations/tanstack-query/root-provider";
import { ApiError, api, call } from "@/lib/api";
import { CHAT_OUTBOX_KEY, idbStorage } from "@/lib/offline/idb";
import { useAuthStore } from "@/stores/auth-store";
import {
  addMessages,
  type ChatMessage,
  fetchNewer,
  patchRoom,
  presenceKey,
  roomKey,
  roomsKey,
  unreadKey,
} from "./chat-api";

// Chat's own outbox, the same local-first model as lib/offline: a message
// or dispute step is shown the moment it's made, kept in IndexedDB until the
// server has it, and sent in order whenever there's a connection. Messages
// carry a clientId, so a resend after a dropped answer is never doubled.

export type ChatOp = {
  /** Also the message's clientId. */
  id: string;
  key: string;
  at: string;
  status: "pending" | "failed";
  error?: string;
} & (
  | { kind: "msg"; body: string }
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
  /** Whose ops these are; another login drops them. */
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

/** Ops left by someone else who used this device are dropped. */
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
  // A dispute step that never reached the server: show the server's state.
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
  // The dispute card and the split's state come from the server.
  await qc.invalidateQueries({ queryKey: roomKey(op.key) });
}

let flushing = false;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let backoff = 1000;

/** Sends pending ops in order; stops at the first network failure and tries
 * again later, parks refusals as "failed" (retry / discard in the bubble). */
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

/* ============================ live socket ============================ */

type ServerEvent =
  | { t: "new"; key: string; id: number }
  | { t: "refresh"; key: string }
  | { t: "typing"; key: string; name: string }
  | { t: "rooms" }
  | { t: "presence"; userId: number };

interface Live {
  connected: boolean;
  /** room key → who is typing there, with when it expires. */
  typing: Record<string, { name: string; until: number }>;
}
export const useChatLive = create<Live>(() => ({
  connected: false,
  typing: {},
}));

let ws: WebSocket | null = null;
let users = 0;
let wsRetry = 1000;
let wsTimer: ReturnType<typeof setTimeout> | undefined;

function onEvent(e: ServerEvent) {
  if (e.t === "presence") {
    // Only the direct chat with them shows it, and the list's dot.
    void qc.invalidateQueries({ queryKey: presenceKey(`u${e.userId}`) });
    qc.setQueryData<{ userId: number | null; online: boolean }[]>(
      roomsKey,
      (rooms) =>
        rooms?.map((r) => (r.userId === e.userId ? { ...r, online: true } : r)),
    );
    return;
  }
  if (e.t === "typing") {
    useChatLive.setState((s) => ({
      typing: {
        ...s.typing,
        [e.key]: { name: e.name, until: Date.now() + 4000 },
      },
    }));
    return;
  }
  if (e.t === "new") {
    // Someone stopped typing the moment their message lands.
    useChatLive.setState((s) => {
      const { [e.key]: _gone, ...typing } = s.typing;
      return { typing };
    });
    if (qc.getQueryData(roomKey(e.key)))
      void fetchNewer(e.key).catch(() =>
        qc.invalidateQueries({ queryKey: roomKey(e.key) }),
      );
  }
  if (e.t === "refresh")
    void qc.invalidateQueries({ queryKey: roomKey(e.key) });
  void qc.invalidateQueries({ queryKey: roomsKey });
  void qc.invalidateQueries({ queryKey: unreadKey });
}

function connect() {
  if (ws || !users) return;
  const proto = location.protocol === "https:" ? "wss" : "ws";
  const sock = new WebSocket(`${proto}://${location.host}/api/chat/ws`);
  ws = sock;
  sock.onopen = () => {
    wsRetry = 1000;
    useChatLive.setState({ connected: true });
    // Catch up on anything missed while the socket was down.
    void qc.invalidateQueries({ queryKey: ["chat"] });
    void flushChat();
  };
  sock.onmessage = (m) => {
    try {
      onEvent(JSON.parse(String(m.data)) as ServerEvent);
    } catch {
      /* ignore malformed */
    }
  };
  sock.onclose = () => {
    ws = null;
    useChatLive.setState({ connected: false });
    if (!users) return;
    clearTimeout(wsTimer);
    wsTimer = setTimeout(connect, wsRetry);
    wsRetry = Math.min(wsRetry * 2, 30_000);
  };
}

/** Keeps the socket open while any chat screen is mounted. */
export function useChatSocket() {
  useEffect(() => {
    users++;
    connect();
    const wake = () => {
      if (document.visibilityState === "visible" && !ws) {
        wsRetry = 1000;
        connect();
      }
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      users--;
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      if (!users) {
        clearTimeout(wsTimer);
        ws?.close();
        ws = null;
      }
    };
  }, []);
}

let lastTyping = 0;
/** Tells the room I'm typing (at most every 3 s). */
export function sendTyping(key: string) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  const now = Date.now();
  if (now - lastTyping < 3000) return;
  lastTyping = now;
  ws.send(JSON.stringify({ t: "typing", key }));
}

/* ============================ optimistic dispute state ============================ */

/** The dispute state the card should show, with this device's unsent steps on top. */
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

/** Refreshes the room's own cache right away for steps that change cards. */
export function touchRoom(key: string) {
  patchRoom(key, (d) => ({ ...d }));
}
