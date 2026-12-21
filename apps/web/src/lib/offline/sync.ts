import { toast } from "sonner";

import { queryClient as qc } from "@/integrations/tanstack-query/root-provider";
import { ApiError } from "@/lib/api";
import { invalidate, MONEY_VIEWS, qk } from "@/lib/query-keys";
import { useBookStore } from "@/stores/book-store";
import { useDraftStore } from "@/stores/draft-store";

import { CHAT_OUTBOX_KEY, clearOfflineStore, forgetKey } from "./idb";
import { overlayPending } from "./optimistic";
import { type Op, opTargetId, useOutbox } from "./outbox";
import { replaceOp, uuid } from "./queue";
import { Blocked, conflictStale, send } from "./send";

export const outbox = () => useOutbox.getState();

/* =============================== engine =============================== */

let running = false;

let timer: ReturnType<typeof setTimeout> | undefined;

let backoff = 2_000;

export function scheduleFlush(delay = backoff) {
  clearTimeout(timer);
  timer = setTimeout(() => void flush(), delay);
}

/** Sends queued ops one by one, in order, until the queue is empty or the
 * network drops. Order matters: an edit can depend on an earlier create. */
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
          // Offline or the server is down: keep everything, try again later.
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
        // The server refused it (validation, deleted category…): park it for
        // the user to retry or discard, and carry on with the rest.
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

/** Confirmed versions are only needed while the cache may still show an
 * older copy: keep the latest few hundred. */
function stillNeeded() {
  const entries = Object.entries(outbox().confirmed);
  return entries.length > 300
    ? Object.fromEntries(
        entries.sort(([, a], [, b]) => b.localeCompare(a)).slice(0, 300),
      )
    : outbox().confirmed;
}

/** Pulls fresh data for everything on screen (after pushing changes). */
export async function refresh() {
  await Promise.all([
    invalidate(qc, MONEY_VIEWS),
    // App-wide settings (shortcut defaults, notice) the admin may have changed,
    // and the user's own (theme, shortcuts) from their other devices.
    qc.invalidateQueries({ queryKey: qk.auth.config }),
    qc.invalidateQueries({ queryKey: qk.profile.config }),
    // Open chats show balances too (a payment recorded on a person or group
    // page moves them). Query key only: the chat module stays lazy.
    qc.invalidateQueries({ queryKey: qk.chat.room }),
  ]);
  if (!outbox().ops.some((o) => o.status === "pending"))
    outbox().set({ lastSyncedAt: Date.now() });
}

/** Push then pull: the "Sync now" button. */
export async function syncNow() {
  await flush();
  if (navigator.onLine) await refresh();
}

export function retryOp(opId: string) {
  replaceOp(opId, { status: "pending", error: undefined });
  // Ops parked only because they waited on this one go again too.
  outbox().update((ops) =>
    ops.map((o) =>
      o.status === "failed" && o.error?.startsWith("Waiting")
        ? { ...o, status: "pending", error: undefined }
        : o,
    ),
  );
  void flush();
}

/** Throws a queued change away and puts the screens back to server data. */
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

/** Starts the engine once: sync on load, when the connection returns, when
 * the tab comes back, and every 30s while anything is waiting. */
export function startSync() {
  if (started) return;
  started = true;

  // Fresh server data has pending local changes replayed on top of it.
  qc.getQueryCache().subscribe((event) => {
    if (event.type !== "updated") return;
    // "Online" means the server answers, not just that there's a network.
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

/** Unsynced changes, for the logout warning. */
export const pendingCount = () => outbox().ops.length;

/* ============================ device data ============================ */

/** Everything kept on this device that belongs to whoever is signed in:
 * half-filled forms and the picked book. */
function resetPerUserStores(ownerId: number | null) {
  useDraftStore.setState({ drafts: {}, ownerId });
  useBookStore.setState({ bookId: null });
  // The lazy chat module's outbox (lib/chat/chat-sync.ts). It also checks
  // its owner when it loads, in case it is already in memory.
  void forgetKey(CHAT_OUTBOX_KEY);
}

/** Resolves once the stores kept in IndexedDB have loaded, so the owner
 * check below compares against the saved owner, not the empty default. */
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

/** Called with the logged-in user: data kept for someone else is dropped. */
export async function claimDevice(userId: number) {
  await hydrated();
  const { ownerId } = outbox();
  const draftOwner = useDraftStore.getState().ownerId;
  if (draftOwner !== userId) {
    // Drafts saved before they had an owner belong to this device's user.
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

/** Logout: nothing about this account stays on the device. */
export async function forgetDevice() {
  useOutbox.setState({
    ops: [],
    idMap: {},
    confirmed: {},
    ownerId: null,
    lastSyncedAt: null,
  });
  resetPerUserStores(null);
  qc.clear();
  await clearOfflineStore();
}
