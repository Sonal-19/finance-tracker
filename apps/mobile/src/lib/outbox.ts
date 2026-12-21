import { onlineManager } from "@tanstack/react-query";
import { uuid } from "expo";
import { AppState } from "react-native";

import { FtNetwork } from "../../modules/ft-native";
import { ApiError } from "./api";
import { queryClient } from "./cache";
import { formatAmount } from "./format";
import { isLocalPdf, localPdfName } from "./local-files";
import { refetchMoney, send, Waiting } from "./outbox/send";
import {
  get,
  newTempId,
  onHydrated,
  setOps,
  targetOf,
  useOutbox,
} from "./outbox/store";
import type {
  Op,
  OpData,
  SettlementBody,
  SplitBody,
  TxnBody,
} from "./outbox/types";

/**
 * The outbox, same model as the web's `lib/offline`: daily entries
 * (transactions, bills, payments, chat messages) are queued here first,
 * shown at once (screens overlay the pending ops on the cached answers, see
 * `overlay*` below), and sent in order when there's a connection. It lives
 * in the kv store, so nothing typed offline is lost if the app is closed.
 *
 * Creates send `clientId` = the op id, so a retry after a lost answer never
 * saves twice (the API dedupes on it). Edits send `baseUpdatedAt` +
 * `editedAt`; a newer change from another device comes back as 409 and the
 * op is parked as failed for the user to resend ("Use mine") or drop.
 */
export { overlayPeople, overlayTxns, pendingTxn } from "./outbox/overlay";
export { onChatSent } from "./outbox/send";
export { realId, useOutbox } from "./outbox/store";
export type * from "./outbox/types";

/** The op being sent right now (its create can't be folded into an edit). */
let inFlight: string | null = null;

function push(data: OpData, label: string, opId: string = uuid.v4()) {
  const op = {
    ...data,
    opId,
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

/**
 * A transaction Siri / Shortcuts logged (the App Group inbox, `useIntentInbox`
 * in `lib/shared.ts`), queued under the intent's own `clientId`: shown at
 * once, and when the intent already saved it the API answers with that row
 * instead of adding it twice. Already queued (or sent) ids are skipped.
 */
export function queueIntentTxn(body: TxnBody, clientId: string) {
  if (get().ops.some((o) => o.opId === clientId)) return;
  push(
    { kind: "txn.create", tempId: newTempId(), body },
    `Add ${txnLabel(body).toLowerCase()}`,
    clientId,
  );
}

export function queueDeleteTxn(id: number) {
  if (unsentCreate(id)) {
    // Never reached the server: forget everything about it.
    setOps((ops) =>
      ops.filter(
        (o) =>
          targetOf(o) !== id &&
          !(
            o.kind === "attach.add" &&
            !o.settlement &&
            !o.owner &&
            o.txnId === id
          ),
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

/** Returns the bill's temp id (files queued for it wait for its create). */
export function queueSplit(body: SplitBody) {
  const tempId = newTempId();
  push(
    { kind: "split.create", tempId, body },
    `Bill ${formatAmount(body.total)} · ${body.description}`,
  );
  return tempId;
}

/** `screenshot`: a local photo of the payment, uploaded once it's saved. */
export function queueSettlement(
  body: SettlementBody,
  name: string,
  screenshot?: string | null,
) {
  const tempId = newTempId();
  const label =
    body.direction === "received"
      ? `${formatAmount(body.amount)} from ${name}`
      : `${formatAmount(body.amount)} paid to ${name}`;
  push({ kind: "settlement.create", tempId, body }, label);
  if (screenshot)
    push(
      {
        kind: "attach.add",
        txnId: tempId,
        settlement: true,
        uri: screenshot,
        name: "payment.jpg",
        type: "image/jpeg",
      },
      `Screenshot: ${label}`,
    );
}

/** A file for a transaction (a local JPEG, or a shared PDF, under
 * Documents/receipts), uploaded after the transaction is saved. */
export const queueAttachment = (
  txnId: number,
  uri: string,
  label = "Receipt photo",
  /** A bill's file (`txnId` is the split) or a recurring rule's. */
  owner?: "split" | "recurring",
) =>
  push(
    isLocalPdf(uri)
      ? {
          kind: "attach.add",
          txnId,
          ...(owner ? { owner } : {}),
          uri,
          name: localPdfName(uri),
          type: "application/pdf",
        }
      : {
          kind: "attach.add",
          txnId,
          ...(owner ? { owner } : {}),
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

/** A photo or PDF for a chat (a local file under Documents/receipts). */
export const queueChatFile = (key: string, uri: string, replyToId?: number) =>
  push(
    isLocalPdf(uri)
      ? {
          kind: "chat.file",
          tempId: newTempId(),
          key,
          uri,
          name: localPdfName(uri),
          type: "application/pdf",
          replyToId,
        }
      : {
          kind: "chat.file",
          tempId: newTempId(),
          key,
          uri,
          name: "photo.jpg",
          type: "image/jpeg",
          replyToId,
        },
    isLocalPdf(uri) ? "Chat file" : "Chat photo",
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

/* ── flush ───────────────────────────────────────────────────────────── */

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
        if (op.kind !== "chat.send" && op.kind !== "chat.file")
          sentMoney = true;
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

/* ── wiring ──────────────────────────────────────────────────────────── */

function setOnline(online: boolean) {
  onlineManager.setOnline(online);
  useOutbox.setState({ online });
  if (online) scheduleFlush(0);
}

if (FtNetwork) {
  setOnline(FtNetwork.isOnline());
  FtNetwork.addListener("change", (e) => setOnline(e.online));
}
AppState.addEventListener("change", (s) => {
  if (s === "active") scheduleFlush(0);
});

onHydrated(() => scheduleFlush(0));
