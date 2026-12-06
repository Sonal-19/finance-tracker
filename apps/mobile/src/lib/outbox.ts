import { onlineManager } from "@tanstack/react-query";
import { uuid } from "expo";
import * as Network from "expo-network";
import Storage from "expo-sqlite/kv-store";
import { Directory, File, Paths } from "expo-file-system";
import { AppState } from "react-native";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { FtNative } from "../../modules/ft-native";
import { removeAndroidPhoto, uploadAndroid } from "./android-photos";
import { ANDROID } from "./platform";
import { APP_HEADERS, ApiError, api, call } from "./api";
import { queryClient } from "./cache";
import { API_URL } from "./config";
import { formatAmount } from "./format";
import { isLocalPdf, localPdfName } from "./local-files";
import { currentToken } from "./session";

/**
 * The outbox, same model as the web's `lib/offline`: daily entries
 * (transactions, bills, payments, chat messages) are queued here first,
 * shown at once (screens overlay the pending ops on the cached answers, see
 * `overlay*` below), and sent in order when there's a connection. It lives
 * in SQLite, so nothing typed offline is lost if the app is closed.
 *
 * Creates send `clientId` = the op id, so a retry after a lost answer never
 * saves twice (the API dedupes on it). Edits send `baseUpdatedAt` +
 * `editedAt`; a newer change from another device comes back as 409 and the
 * op is parked as failed for the user to resend ("Use mine") or drop.
 */

export type TxnBody = {
  type: "credit" | "debit";
  amount: number;
  categoryId: number;
  accountId?: number;
  bookId?: number;
  /** Event to tag it to; null removes the tag on an edit. */
  eventId?: number | null;
  date: string;
  note?: string | null;
};

export type SplitBody = {
  /** Turn this transaction into the split (temp id until it's sent); its
   * files move to the split's "your share" row. */
  fromTransactionId?: number;
  description: string;
  total: number;
  date: string;
  groupId?: number | null;
  paidByPersonId?: number | null;
  method: "equal" | "exact" | "percent" | "shares";
  participants: { personId: number | null; value?: number }[];
  categoryId?: number | null;
  ownShare?: "recorded" | "skipped";
  note?: string | null;
};

export type SettlementBody = {
  personId: number;
  groupId?: number | null;
  direction: "received" | "paid";
  amount: number;
  date?: string;
  note?: string | null;
};

export type OpData =
  | { kind: "txn.create"; tempId: number; body: TxnBody }
  | {
      kind: "txn.update";
      id: number;
      body: TxnBody;
      /** The `updatedAt` of the row the edit was made on. */
      base?: string;
    }
  | { kind: "txn.delete"; id: number }
  | { kind: "split.create"; tempId: number; body: SplitBody }
  | { kind: "settlement.create"; tempId: number; body: SettlementBody }
  | {
      kind: "attach.add";
      /** The transaction (temp id until its create has gone out). */
      txnId: number;
      /** A local file (the scanned receipt under Documents/receipts). */
      uri: string;
      name: string;
      type: string;
    }
  | {
      kind: "chat.send";
      tempId: number;
      key: string;
      body: string;
      replyToId?: number;
    };

export type Op = OpData & {
  opId: string;
  /** When the user made it (sent as `editedAt` on edits). */
  at: string;
  label: string;
  status: "pending" | "failed";
  error?: string;
  /** Resend an edit without the conflict check ("Use mine"). */
  force?: boolean;
};

type State = {
  ops: Op[];
  /** Temporary (negative) id → the id the server gave it. */
  idMap: Record<string, number>;
  online: boolean;
  syncing: boolean;
  hydrated: boolean;
};

export const useOutbox = create<State>()(
  persist(
    (): State => ({
      ops: [],
      idMap: {},
      online: true,
      syncing: false,
      hydrated: false,
    }),
    {
      name: "outbox",
      storage: createJSONStorage(() => Storage),
      partialize: ({ ops, idMap }) => ({ ops, idMap }) as State,
      onRehydrateStorage: () => () => {
        useOutbox.setState({ hydrated: true });
        scheduleFlush(0);
      },
    },
  ),
);

const get = () => useOutbox.getState();
const setOps = (fn: (ops: Op[]) => Op[]) =>
  useOutbox.setState((s) => ({ ops: fn(s.ops) }));

/** Negative ids mark rows that only exist on this device so far. */
const newTempId = () => -(Math.floor(Math.random() * 2 ** 30) + 1);

export const realId = (id: number) => (id > 0 ? id : (get().idMap[id] ?? null));

const targetOf = (op: Op) =>
  "tempId" in op ? op.tempId : "id" in op ? op.id : null;

let inFlight: string | null = null;

function push(data: OpData, label: string) {
  const op = {
    ...data,
    opId: uuid.v4(),
    at: new Date().toISOString(),
    label,
    status: "pending",
  } as Op;
  setOps((ops) => [...ops, op]);
  scheduleFlush(0);
  return op;
}

/** The queued create of a row that hasn't started sending. */
function unsentCreate(id: number) {
  if (id > 0) return undefined;
  return get().ops.find(
    (o) =>
      targetOf(o) === id && o.kind.endsWith(".create") && o.opId !== inFlight,
  );
}

const categoryName = (id: number) =>
  queryClient
    .getQueryData<{ id: number; name: string }[]>(["categories"])
    ?.find((c) => c.id === id)?.name;

const txnLabel = (b: TxnBody) =>
  `${b.type === "credit" ? "Income" : "Expense"} ${formatAmount(b.amount)}${
    categoryName(b.categoryId) ? ` · ${categoryName(b.categoryId)}` : ""
  }`;

/* ── enqueue ─────────────────────────────────────────────────────────── */

export function queueSaveTxn(
  body: TxnBody,
  edit?: { id: number; base?: string },
) {
  if (!edit)
    return push(
      { kind: "txn.create", tempId: newTempId(), body },
      `Add ${txnLabel(body).toLowerCase()}`,
    );
  const local = unsentCreate(edit.id);
  if (local?.kind === "txn.create") {
    // Not on the server yet: the edit just becomes the create.
    setOps((ops) =>
      ops.map((o) =>
        o.opId === local.opId
          ? ({ ...local, body, status: "pending", error: undefined } as Op)
          : o,
      ),
    );
    scheduleFlush(0);
    return local;
  }
  // A second edit before the first went out replaces it (same base).
  const queued = get().ops.find(
    (o) => o.kind === "txn.update" && o.id === edit.id && o.opId !== inFlight,
  );
  if (queued?.kind === "txn.update") {
    setOps((ops) =>
      ops.map((o) =>
        o.opId === queued.opId
          ? {
              ...queued,
              body,
              at: new Date().toISOString(),
              status: "pending",
              error: undefined,
            }
          : o,
      ),
    );
    scheduleFlush(0);
    return queued;
  }
  return push(
    { kind: "txn.update", id: edit.id, body, base: edit.base },
    `Edit ${txnLabel(body).toLowerCase()}`,
  );
}

export function queueDeleteTxn(id: number) {
  if (unsentCreate(id)) {
    // Never reached the server: forget everything about it.
    setOps((ops) =>
      ops.filter(
        (o) =>
          targetOf(o) !== id && !(o.kind === "attach.add" && o.txnId === id),
      ),
    );
    return;
  }
  setOps((ops) =>
    ops.filter(
      (o) => !(o.kind === "txn.update" && o.id === id && o.opId !== inFlight),
    ),
  );
  push({ kind: "txn.delete", id }, "Delete an entry");
}

export const queueSplit = (body: SplitBody) =>
  push(
    { kind: "split.create", tempId: newTempId(), body },
    `Bill ${formatAmount(body.total)} · ${body.description}`,
  );

export const queueSettlement = (body: SettlementBody, name: string) =>
  push(
    { kind: "settlement.create", tempId: newTempId(), body },
    body.direction === "received"
      ? `${formatAmount(body.amount)} from ${name}`
      : `${formatAmount(body.amount)} paid to ${name}`,
  );

/** A file for a transaction (a local JPEG, or a shared PDF, under
 * Documents/receipts), uploaded after the transaction is saved. */
export const queueAttachment = (
  txnId: number,
  uri: string,
  label = "Receipt photo",
) =>
  push(
    isLocalPdf(uri)
      ? {
          kind: "attach.add",
          txnId,
          uri,
          name: localPdfName(uri),
          type: "application/pdf",
        }
      : {
          kind: "attach.add",
          txnId,
          uri,
          name: "receipt.jpg",
          type: "image/jpeg",
        },
    label,
  );

export const queueChat = (key: string, body: string, replyToId?: number) =>
  push(
    { kind: "chat.send", tempId: newTempId(), key, body, replyToId },
    `Message: ${body.slice(0, 40)}`,
  );

/** Failed ops: send again (edits skip the conflict check) or drop. */
export function retryOp(opId: string) {
  setOps((ops) =>
    ops.map((o) =>
      o.opId === opId
        ? { ...o, status: "pending", error: undefined, force: true }
        : o,
    ),
  );
  scheduleFlush(0);
}
export function discardOp(opId: string) {
  setOps((ops) => ops.filter((o) => o.opId !== opId));
  void refetchMoney();
}

/** Sign-out / another user: nothing of theirs stays queued here. */
export function clearOutbox() {
  useOutbox.setState({ ops: [], idMap: {} });
}

/* ── send ────────────────────────────────────────────────────────────── */

const MONEY = [
  "transactions",
  "events",
  "reports",
  "budgets",
  "accounts",
  "books",
  "categories",
  "people",
  "split-groups",
  "splits",
  // Chat balance strips and bill/payment cards.
  "chat",
  // A transaction's files, once a queued photo is up.
  "attachments",
];
const refetchMoney = () =>
  Promise.all(
    MONEY.map((k) => queryClient.invalidateQueries({ queryKey: [k] })),
  );

/** Sends one op; returns the server id a create got. */
async function send(op: Op): Promise<number | null> {
  switch (op.kind) {
    case "txn.create": {
      const row = await call(
        api.transactions.post({ ...op.body, clientId: op.opId }),
      );
      return row?.id ?? null;
    }
    case "txn.update": {
      const id = realId(op.id);
      if (!id) throw new Waiting();
      await call(
        api.transactions({ id }).patch({
          ...op.body,
          ...(op.force ? {} : { baseUpdatedAt: op.base }),
          editedAt: op.at,
        }),
      );
      return null;
    }
    case "txn.delete": {
      const id = realId(op.id);
      if (!id) throw new Waiting();
      await call(api.transactions({ id }).delete()).catch((e) => {
        // Already gone is what we wanted.
        if (!(e instanceof ApiError && e.status === 404)) throw e;
      });
      return null;
    }
    case "split.create": {
      const { fromTransactionId, ...body } = op.body;
      const from = fromTransactionId ? realId(fromTransactionId) : undefined;
      if (fromTransactionId && !from) throw new Waiting();
      const row = await call(
        api.splits.post({
          ...body,
          ...(from ? { fromTransactionId: from } : {}),
          clientId: op.opId,
        }),
      );
      return row?.id ?? null;
    }
    case "settlement.create": {
      const row = await call(
        api.settlements.post({ ...op.body, clientId: op.opId }),
      );
      return row?.id ?? null;
    }
    case "attach.add": {
      const id = realId(op.txnId);
      if (!id) throw new Waiting();
      await upload(id, op);
      if (ANDROID) removeAndroidPhoto(op.uri);
      else FtNative?.removeReceiptImage(op.uri);
      return null;
    }
    case "chat.send": {
      const msg = await call(
        api.chat.rooms({ key: op.key }).messages.post({
          body: op.body,
          clientId: op.opId,
          ...(op.replyToId && op.replyToId > 0
            ? { replyToId: op.replyToId }
            : {}),
        }),
      );
      chatSent?.(op.key, msg);
      return msg.id;
    }
  }
}

/** Multipart upload, done natively from the file on disk (React Native's
 * fetch here can't send `{ uri }` file parts). */
/** Same arguments as FtNative.uploadFile. The server keeps the file part's
 * own name, which here is the file's on disk: a PDF (stored as
 * `<uuid>--<name>.pdf`) goes up from a copy under its real name. */
const uploadAndroidFile = async (
  url: string,
  headers: Record<string, string>,
  fields: Record<string, string>,
  uri: string,
  name: string,
  type: string,
) => {
  if (type !== "application/pdf")
    return uploadAndroid(url, headers, fields, uri, type);
  const dir = new Directory(Paths.cache, `upload-${Date.now()}`);
  dir.create({ intermediates: true });
  try {
    const named = new File(dir, name);
    new File(uri).copy(named);
    return await uploadAndroid(url, headers, fields, named.uri, type);
  } finally {
    try {
      dir.delete();
    } catch {}
  }
};

async function upload(
  transactionId: number,
  op: { uri: string; name: string; type: string },
) {
  if (!FtNative && !ANDROID)
    throw new ApiError("Attachments need the phone app", 400);
  const token = currentToken();
  let res: { status: number; body: string };
  try {
    res = await (ANDROID ? uploadAndroidFile : FtNative!.uploadFile)(
      `${API_URL}/api/attachments`,
      {
        ...APP_HEADERS,
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      { transactionId: String(transactionId) },
      op.uri,
      op.name,
      op.type,
    );
  } catch {
    throw new ApiError("You're offline. This needs a connection.", 0);
  }
  if (res.status >= 200 && res.status < 300) return;
  // The transaction is gone: nothing to attach to, drop the photo.
  if (res.status === 404) {
    if (ANDROID) removeAndroidPhoto(op.uri);
    else FtNative?.removeReceiptImage(op.uri);
    return;
  }
  let message = `Upload failed (${res.status})`;
  try {
    message = (JSON.parse(res.body) as { message?: string }).message ?? message;
  } catch {}
  throw new ApiError(message, res.status);
}

/** An edit of a row whose create hasn't gone out yet. */
class Waiting extends Error {}

/** The chat module hooks in here to put a sent message in its room. */
let chatSent: ((key: string, msg: { id: number }) => void) | undefined;
export const onChatSent = (fn: typeof chatSent) => {
  chatSent = fn;
};

let timer: ReturnType<typeof setTimeout> | undefined;
let backoff = 2_000;

export function scheduleFlush(ms: number) {
  clearTimeout(timer);
  timer = setTimeout(() => void flush(), ms);
}

export async function flush() {
  const s = get();
  if (!s.hydrated || s.syncing || !s.online) return;
  useOutbox.setState({ syncing: true });
  let sentMoney = false;
  try {
    for (;;) {
      const op = get().ops.find((o) => o.status === "pending");
      if (!op) break;
      inFlight = op.opId;
      try {
        const id = await send(op);
        const temp = targetOf(op);
        useOutbox.setState((st) => ({
          ops: st.ops.filter((o) => o.opId !== op.opId),
          idMap:
            id && temp !== null && temp < 0
              ? { ...st.idMap, [temp]: id }
              : st.idMap,
        }));
        if (op.kind !== "chat.send") sentMoney = true;
        backoff = 2_000;
      } catch (e) {
        if (e instanceof Waiting) {
          // Its create failed: this waits for that one to be fixed.
          setOps((ops) =>
            ops.map((o) =>
              o.opId === op.opId
                ? {
                    ...o,
                    status: "failed",
                    error: "Waiting for the entry it changes to be saved",
                  }
                : o,
            ),
          );
          continue;
        }
        if (e instanceof ApiError && !e.isNetwork && e.status !== 429) {
          // A refusal: park it (and say why) so the rest can go.
          setOps((ops) =>
            ops.map((o) =>
              o.opId === op.opId
                ? {
                    ...o,
                    status: "failed",
                    error:
                      e.status === 409 && op.kind === "txn.update"
                        ? "Changed on another device since you edited it"
                        : e.message,
                  }
                : o,
            ),
          );
          continue;
        }
        // Offline / server trouble: try again later, in order (the
        // reason stays on the op for the sync panel).
        const why = e instanceof Error ? e.message : String(e);
        setOps((ops) =>
          ops.map((o) => (o.opId === op.opId ? { ...o, error: why } : o)),
        );
        scheduleFlush(backoff);
        backoff = Math.min(backoff * 2, 60_000);
        break;
      }
    }
  } finally {
    inFlight = null;
    useOutbox.setState({ syncing: false });
    if (sentMoney) void refetchMoney();
  }
}

/* ── overlay: pending ops on top of cached answers ───────────────────── */

type Named = {
  id: number;
  name: string;
  color?: string | null;
  icon?: string | null;
};

/** A transaction row built from a queued create/edit, shaped like the API's. */
export function pendingTxn<T>(id: number, body: TxnBody, base?: T): T {
  const cats = queryClient.getQueryData<Named[]>(["categories"]) ?? [];
  const accounts =
    queryClient.getQueryData<{
      accounts: (Named & { defaultSince: unknown })[];
    }>(["accounts"])?.accounts ?? [];
  const cat = cats.find((c) => c.id === body.categoryId);
  const acc =
    accounts.find((a) => a.id === body.accountId) ??
    accounts.find((a) => a.defaultSince) ??
    accounts[0];
  const prev = (base ?? {}) as Record<string, unknown>;
  return {
    ...prev,
    id,
    type: body.type,
    amount: body.amount,
    date: body.date,
    note: body.note ?? null,
    category: cat
      ? { id: cat.id, name: cat.name, color: cat.color, icon: cat.icon }
      : (prev.category ?? {
          id: body.categoryId,
          name: "…",
          color: null,
          icon: null,
        }),
    account: acc
      ? { id: acc.id, name: acc.name }
      : (prev.account ?? { id: 0, name: "" }),
    book: prev.book ?? null,
    updatedAt: prev.updatedAt ?? new Date().toISOString(),
    attachmentCount: prev.attachmentCount ?? 0,
    _sync: "pending",
  } as T;
}

/** Applies queued transaction ops to a list from the server. */
export function overlayTxns<T extends { id: number; date: string }>(
  items: T[],
  ops: Op[],
  idMap: Record<string, number>,
  /** Only the newest page gets the new rows. */
  first: boolean,
): T[] {
  let out = items;
  const gone = new Set<number>();
  for (const op of ops) {
    if (op.kind === "txn.delete") gone.add(realId(op.id) ?? op.id);
    if (op.kind === "txn.update") {
      const id = op.id > 0 ? op.id : (idMap[op.id] ?? op.id);
      out = out.map((t) => (t.id === id ? pendingTxn(t.id, op.body, t) : t));
    }
  }
  if (gone.size) out = out.filter((t) => !gone.has(t.id));
  if (first) {
    const fresh = ops
      .filter((o) => o.kind === "txn.create")
      // Sent but the list hasn't been refetched yet: the real row is coming.
      .filter(
        (o) =>
          !out.some((t) => t.id === idMap[(o as { tempId: number }).tempId]),
      )
      .map((o) =>
        pendingTxn<T>(
          (o as { tempId: number }).tempId,
          (o as { body: TxnBody }).body,
        ),
      );
    if (fresh.length)
      out = [...fresh, ...out].sort((a, b) =>
        a.date < b.date ? 1 : a.date > b.date ? -1 : 0,
      );
  }
  return out;
}

/** Queued payments and bills move these balances straight away. */
export function overlayPeople<
  P extends { id: number; balance: { net: number } },
>(people: P[], ops: Op[]): P[] {
  const delta = new Map<number, number>();
  for (const op of ops) {
    if (op.kind !== "settlement.create") continue;
    const d =
      op.body.direction === "received" ? -op.body.amount : op.body.amount;
    delta.set(op.body.personId, (delta.get(op.body.personId) ?? 0) + d);
  }
  if (!delta.size) return people;
  return people.map((p) =>
    delta.has(p.id)
      ? {
          ...p,
          balance: {
            ...p.balance,
            net: p.balance.net + (delta.get(p.id) ?? 0),
          },
        }
      : p,
  );
}

/* ── wiring ──────────────────────────────────────────────────────────── */

function setOnline(online: boolean) {
  onlineManager.setOnline(online);
  useOutbox.setState({ online });
  if (online) scheduleFlush(0);
}

void Network.getNetworkStateAsync()
  .then((s) =>
    setOnline(s.isConnected !== false && s.isInternetReachable !== false),
  )
  .catch(() => {});
Network.addNetworkStateListener((s) =>
  setOnline(s.isConnected !== false && s.isInternetReachable !== false),
);
AppState.addEventListener("change", (s) => {
  if (s === "active") scheduleFlush(0);
});
