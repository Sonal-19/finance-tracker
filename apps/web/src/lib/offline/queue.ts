import type { TransferInput } from "@/hooks/use-accounts";
import type { Category, Txn, TxnInput } from "@/hooks/use-finance";
import type { SettlementInput, Split, SplitInput } from "@/hooks/use-splits";
import { queryClient as qc } from "@/integrations/tanstack-query/root-provider";
import { formatAmount } from "@/lib/format";
import {
  applyChange,
  changeOf,
  findSplit,
  findTransfer,
  findTxn,
} from "./optimistic";
import { buildSplit, buildTransfer, buildTxn } from "./optimistic-build";
import { newTempId, type Op, type OpData, opTargetId } from "./outbox";
import { outbox, scheduleFlush } from "./sync";

/** Everything a synced change can move. */
export const MONEY_KEYS = [
  "transactions",
  "reports",
  "budgets",
  "accounts",
  "events",
  "books",
  "splits",
  "people",
  "split-groups",
  "categories",
  "recurring",
];

export const uuid = () => crypto.randomUUID();

/* ============================== enqueue ============================== */

function push(data: OpData, label: string): Op {
  const op = {
    ...data,
    opId: uuid(),
    at: new Date().toISOString(),
    label,
    status: "pending",
  } as Op;
  outbox().update((ops) => [...ops, op]);
  scheduleFlush(0);
  return op;
}

/** A queued op on `id` that hasn't started sending, and can still be changed. */
function editable<K extends Op["kind"]>(kind: K, id: number) {
  const { ops, inFlight } = outbox();
  return ops.find(
    (o) =>
      o.kind === kind &&
      opTargetId(o) === id &&
      o.opId !== inFlight &&
      o.status === "pending",
  ) as Extract<Op, { kind: K }> | undefined;
}

/** The create of a row that only exists here (queued or refused, not being
 * sent right now): edits fold into it and a delete just drops it. */
function unsentCreate<K extends Op["kind"]>(kind: K, id: number) {
  if (id > 0) return undefined;
  const { ops, inFlight } = outbox();
  return ops.find(
    (o) => o.kind === kind && opTargetId(o) === id && o.opId !== inFlight,
  ) as Extract<Op, { kind: K }> | undefined;
}

export function replaceOp(opId: string, patch: Partial<Op>) {
  outbox().update((ops) =>
    ops.map((o) => (o.opId === opId ? ({ ...o, ...patch } as Op) : o)),
  );
  scheduleFlush(0);
}

/** Drops every queued op about one local-only row (it never reached the server). */
function dropLocal(id: number) {
  outbox().update((ops) => ops.filter((o) => opTargetId(o) !== id));
}

const catName = (id: number | null | undefined) =>
  qc.getQueryData<Category[]>(["categories"])?.find((c) => c.id === id)?.name;

function txnLabel(b: TxnInput) {
  const amount =
    b.currency === "USD"
      ? `$${(b.amount / 100).toLocaleString("en-IN")}`
      : formatAmount(b.amount);
  const cat = catName(b.categoryId);
  return `${b.type === "credit" ? "Income" : "Expense"} ${amount}${cat ? ` · ${cat}` : ""}`;
}

/* ---- transactions ---- */

export function queueSaveTxn(
  input: TxnInput & { id?: number },
  files: File[] = [],
): Txn {
  const { id, ...body } = input;
  const label = txnLabel(body);
  if (id === undefined) {
    const op = push(
      { kind: "txn.create", tempId: newTempId(), body, files },
      `Add ${label.toLowerCase()}`,
    );
    const c = changeOf(qc, op)!;
    applyChange(qc, c);
    return c.next as Txn;
  }
  const shown = findTxn(qc, id);
  const pendingCreate = unsentCreate("txn.create", id);
  if (pendingCreate) {
    // Still only on this device: fold the edit into the create (and send a
    // refused one again with the fix).
    replaceOp(pendingCreate.opId, {
      body,
      files: [...(pendingCreate.files ?? []), ...files],
      label: `Add ${label.toLowerCase()}`,
      status: "pending",
      error: undefined,
    } as Partial<Op>);
    const next = buildTxn(qc, id, body, shown, pendingCreate.opId);
    applyChange(qc, { entity: "txn", prev: shown, next });
    return next;
  }
  const pendingEdit = editable("txn.update", id);
  const prev = pendingEdit?.prev ?? shown;
  if (!prev) throw new Error("This entry isn't loaded. Refresh and try again.");
  const next = buildTxn(qc, id, body, prev);
  if (pendingEdit)
    replaceOp(pendingEdit.opId, {
      body,
      files: [...(pendingEdit.files ?? []), ...files],
      at: new Date().toISOString(),
      label: `Edit ${label.toLowerCase()}`,
    } as Partial<Op>);
  else
    push(
      { kind: "txn.update", id, body, prev, files },
      `Edit ${label.toLowerCase()}`,
    );
  applyChange(qc, { entity: "txn", prev: shown ?? prev, next });
  return next;
}

export function queueDeleteTxn(id: number): Txn | null {
  const shown = findTxn(qc, id);
  const pendingEdit = editable("txn.update", id);
  if (unsentCreate("txn.create", id)) dropLocal(id);
  else {
    if (pendingEdit)
      outbox().update((ops) => ops.filter((o) => o.opId !== pendingEdit.opId));
    const prev = pendingEdit?.prev ?? shown;
    push(
      { kind: "txn.delete", id, prev },
      `Delete ${prev ? txnLabel(txnInputOf(prev)).toLowerCase() : "transaction"}`,
    );
  }
  if (shown) applyChange(qc, { entity: "txn", prev: shown, next: null });
  return shown;
}

/** A saved row back as the body that would recreate it (undo, "restore theirs"). */
export function txnInputOf(t: Txn): TxnInput {
  return {
    type: t.type,
    ...(t.originalCurrency === "USD" && t.originalAmount !== null
      ? {
          amount: t.originalAmount,
          currency: "USD" as const,
          fxRate: t.fxRate ?? undefined,
        }
      : { amount: t.amount }),
    categoryId: t.category.id,
    date: String(t.date).slice(0, 10),
    accountId: t.account.id,
    bookId: t.book.id,
    eventId: t.event?.id ?? null,
    note: t.note,
  };
}

/* ---- transfers ---- */

export function queueAddTransfer(body: TransferInput) {
  const tempId = newTempId();
  const next = buildTransfer(qc, tempId, body);
  push(
    { kind: "transfer.create", tempId, body },
    `Move ${formatAmount(body.amount)} from ${next.from.name} to ${next.to.name}`,
  );
  applyChange(qc, { entity: "transfer", prev: null, next });
  return next;
}

export function queueDeleteTransfer(id: number) {
  const prev = findTransfer(qc, id);
  if (unsentCreate("transfer.create", id)) dropLocal(id);
  else
    push(
      { kind: "transfer.delete", id, prev },
      `Delete transfer${prev ? ` of ${formatAmount(prev.amount)}` : ""}`,
    );
  if (prev) applyChange(qc, { entity: "transfer", prev, next: null });
}

/* ---- splits ---- */

export function queueSaveSplit(input: SplitInput & { id?: number }): Split {
  const { id, ...body } = input;
  const label = `${body.description.trim()} (${formatAmount(body.total)})`;
  if (id === undefined) {
    const tempId = newTempId();
    const next = buildSplit(qc, tempId, body);
    push({ kind: "split.create", tempId, body }, `Split ${label}`);
    applyChange(qc, { entity: "split", prev: null, next });
    return next;
  }
  const shown = findSplit(qc, id);
  const next = buildSplit(qc, id, body, shown);
  const pendingCreate = unsentCreate("split.create", id);
  const pendingEdit = editable("split.update", id);
  if (pendingCreate)
    replaceOp(pendingCreate.opId, {
      body,
      label: `Split ${label}`,
      status: "pending",
      error: undefined,
    } as Partial<Op>);
  else if (pendingEdit)
    replaceOp(pendingEdit.opId, {
      body,
      at: new Date().toISOString(),
      label: `Edit split ${label}`,
    } as Partial<Op>);
  else
    push(
      { kind: "split.update", id, body, prev: shown },
      `Edit split ${label}`,
    );
  applyChange(qc, { entity: "split", prev: shown, next });
  return next;
}

export function queueDeleteSplit(id: number) {
  const shown = findSplit(qc, id);
  const pendingEdit = editable("split.update", id);
  if (unsentCreate("split.create", id)) dropLocal(id);
  else {
    if (pendingEdit)
      outbox().update((ops) => ops.filter((o) => o.opId !== pendingEdit.opId));
    push(
      { kind: "split.delete", id, prev: pendingEdit?.prev ?? shown },
      `Delete split${shown ? ` ${shown.description}` : ""}`,
    );
  }
  if (shown) applyChange(qc, { entity: "split", prev: shown, next: null });
}

/* ---- settlements ---- */

export function queueAddSettlement(body: SettlementInput, personName?: string) {
  push(
    { kind: "settlement.create", tempId: newTempId(), body },
    body.direction === "received"
      ? `${formatAmount(body.amount)} received${personName ? ` from ${personName}` : ""}`
      : `${formatAmount(body.amount)} paid${personName ? ` to ${personName}` : ""}`,
  );
}

export function queueDeleteSettlement(id: number) {
  if (unsentCreate("settlement.create", id)) dropLocal(id);
  else push({ kind: "settlement.delete", id }, "Remove a recorded payment");
}
