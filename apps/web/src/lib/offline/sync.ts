import { toast } from "sonner";

import { queryClient as qc } from "@/integrations/tanstack-query/root-provider";
import { ApiError } from "@/lib/api";
import { invalidate, MONEY_VIEWS, qk } from "@/lib/query-keys";
import { setAgentToken } from "@/stores/agent-store";
import { useBookStore } from "@/stores/book-store";
import { useDraftStore } from "@/stores/draft-store";

import { CHAT_OUTBOX_KEY, clearOfflineStore, forgetKey } from "./idb";
import { overlayPending } from "./optimistic";
import { type Op, opTargetId, useOutbox } from "./outbox";
import { replaceOp, uuid } from "./queue";
import { Blocked, conflictStale, send } from "./send";

export const outbox = () => useOutbox.getState();

let running = false;

let timer: ReturnType<typeof setTimeout> | undefined;

let backoff = 2_000;

export function scheduleFlush(delay = backoff) {
  clearTimeout(timer);
  timer = setTimeout(() => void flush(), delay);
}

export async function flush() {
  const s = outbox();
  if (running || !s.hydrated) return;
  if (!navigator.onLine) {
    s.set({ online: false });
    return;
  }
  running = true;
  s.set({ syncing: true });
  let sent = 0;
  try {
    for (;;) {
      const op = outbox().ops.find((o) => o.status === "pending");
      if (!op) break;
      outbox().set({ inFlight: op.opId });
      try {
        const follow = await send(op);
        sent++;
        outbox().set({ online: true });
        outbox().update((ops) =>
          follow
            ? ops.map((o) =>
                o.opId === op.opId
                  ? ({
                      ...follow,
                      opId: uuid(),
                      at: op.at,
                      label: `Attach files to: ${op.label}`,
                      status: "pending",
                    } as Op)
                  : o,
              )
            : ops.filter((o) => o.opId !== op.opId),
        );
        backoff = 2_000;
      } catch (e) {
        const err = e as ApiError | Error;
        if (err instanceof ApiError && err.isNetwork) {
          outbox().set({ online: false });
          backoff = Math.min(backoff * 2, 60_000);
          scheduleFlush();
          return;
        }
        if (err instanceof ApiError && err.status === 409) {
          outbox().update((ops) => ops.filter((o) => o.opId !== op.opId));
          conflictStale(op);
          sent++;
          continue;
        }
        outbox().update((ops) =>
          ops.map((o) =>
            o.opId === op.opId
              ? { ...o, status: "failed", error: err.message }
              : o,
          ),
        );
        if (!(err instanceof Blocked))
          toast.error(`Couldn't save: ${op.label}`, {
            description: err.message,
            duration: 10_000,
          });
      }
    }
  } finally {
    running = false;
    outbox().set({ syncing: false, inFlight: null, confirmed: stillNeeded() });
  }
  if (sent || !outbox().lastSyncedAt) await refresh();
}

function stillNeeded() {
  const entries = Object.entries(outbox().confirmed);
  return entries.length > 300
    ? Object.fromEntries(
        entries.sort(([, a], [, b]) => b.localeCompare(a)).slice(0, 300),
      )
    : outbox().confirmed;
}

export async function refresh() {
  await Promise.all([
    invalidate(qc, MONEY_VIEWS),
    qc.invalidateQueries({ queryKey: qk.auth.config }),
    qc.invalidateQueries({ queryKey: qk.profile.config }),
    qc.invalidateQueries({ queryKey: qk.chat.room }),
  ]);
  if (!outbox().ops.some((o) => o.status === "pending"))
    outbox().set({ lastSyncedAt: Date.now() });
}

export async function syncNow() {
  await flush();
  if (navigator.onLine) await refresh();
}

export function retryOp(opId: string) {
  replaceOp(opId, { status: "pending", error: undefined });
  outbox().update((ops) =>
    ops.map((o) =>
      o.status === "failed" && o.error?.startsWith("Waiting")
        ? { ...o, status: "pending", error: undefined }
        : o,
    ),
  );
  void flush();
}

export function discardOp(opId: string) {
  const op = outbox().ops.find((o) => o.opId === opId);
  if (!op) return;
  const id = opTargetId(op);
  outbox().update((ops) =>
    ops.filter(
      (o) =>
        o.opId !== opId &&
        !(id !== null && id < 0 && "tempId" in op && opTargetId(o) === id),
    ),
  );
  void refresh();
}

export let started = false;

export function startSync() {
  if (started) return;
  started = true;

  qc.getQueryCache().subscribe((event) => {
    if (event.type !== "updated") return;
    const { action } = event;
    if (action.type === "error") {
      if (
        action.error instanceof ApiError &&
        action.error.isNetwork &&
        outbox().online
      ) {
        outbox().set({ online: false });
        scheduleFlush();
      }
      return;
    }
    if (action.type !== "success" || action.manual) return;
    if (!outbox().online) outbox().set({ online: true });
    const { ops, inFlight } = outbox();
    const pending = ops.filter((o) => o.opId !== inFlight);
    if (pending.length) {
      const q = event.query;
      const next = overlayPending(qc, q.queryKey, q.state.data, pending);
      if (next !== q.state.data) qc.setQueryData(q.queryKey, next);
    } else if (!outbox().syncing) outbox().set({ lastSyncedAt: Date.now() });
  });

  const online = () => {
    outbox().set({ online: true });
    backoff = 2_000;
    void syncNow();
  };
  window.addEventListener("online", online);
  window.addEventListener("offline", () => outbox().set({ online: false }));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && outbox().ops.length)
      void flush();
  });
  setInterval(() => {
    if (outbox().ops.some((o) => o.status === "pending")) void flush();
  }, 30_000);

  const go = () => void flush();
  if (outbox().hydrated) go();
  else {
    const unsub = useOutbox.subscribe((s) => {
      if (s.hydrated) {
        unsub();
        go();
      }
    });
  }
}

export const pendingCount = () => outbox().ops.length;

function resetPerUserStores(ownerId: number | null) {
  useDraftStore.setState({ drafts: {}, ownerId });
  useBookStore.setState({ bookId: null });
  void forgetKey(CHAT_OUTBOX_KEY);
}

const hydrated = () =>
  Promise.all(
    [useOutbox, useDraftStore].map(
      (store) =>
        new Promise<void>((resolve) => {
          if (store.persist.hasHydrated()) resolve();
          else {
            const unsub = store.persist.onFinishHydration(() => {
              unsub();
              resolve();
            });
          }
        }),
    ),
  );

export async function claimDevice(userId: number) {
  await hydrated();
  const { ownerId } = outbox();
  const draftOwner = useDraftStore.getState().ownerId;
  if (draftOwner !== userId) {
    if (draftOwner === null && ownerId === userId)
      useDraftStore.setState({ ownerId: userId });
    else resetPerUserStores(userId);
  }
  if (ownerId === userId) return;
  if (ownerId !== null) {
    useOutbox.setState({
      ops: [],
      idMap: {},
      confirmed: {},
      lastSyncedAt: null,
    });
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== qk.auth.all[0] });
  }
  useOutbox.setState({ ownerId: userId });
}

export async function forgetDevice() {
  useOutbox.setState({
    ops: [],
    idMap: {},
    confirmed: {},
    ownerId: null,
    lastSyncedAt: null,
  });
  resetPerUserStores(null);
  setAgentToken(null);
  qc.clear();
  await clearOfflineStore();
}
