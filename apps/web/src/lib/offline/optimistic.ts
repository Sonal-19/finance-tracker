import type { QueryClient, QueryKey } from "@tanstack/react-query";

import type { Transfer } from "@/hooks/use-accounts";
import type { Split } from "@/hooks/use-splits";
import type { Txn, TxnSummary } from "@/hooks/use-transactions";
import { qk } from "@/lib/query-keys";

import { buildSplit, buildTransfer, buildTxn } from "./optimistic-build";
import {
  type Filters,
  type Infinite,
  patchBalancesQuery,
  patchPage,
  patchSummary,
  transferBalanceDeltas,
  txnBalanceDeltas,
  type TxnPage,
} from "./optimistic-patch";
import type { Op } from "./outbox";

/** One cached query's data after a transaction goes from `prev` to `next`. */
export function patchTxnQuery(
  key: QueryKey,
  data: unknown,
  prev: Txn | null,
  next: Txn | null,
): unknown {
  if (data === undefined) return data;
  if (key[0] === qk.accounts.all[0])
    return patchBalancesQuery(key, data, txnBalanceDeltas(prev, next));
  if (key[0] !== qk.transactions.all[0]) return data;
  if (key[1] === "summary")
    return patchSummary(data as TxnSummary, key[2] as Filters, prev, next);
  if (key[1] === "page") {
    const page = data as TxnPage;
    return patchPage(page, key[2] as Filters, prev, next, {
      first: key[3] === 1,
      last: !page.hasMore,
    });
  }
  const inf = data as Infinite<TxnPage>;
  if (!inf.pages) return data;
  const f = key[1] as Filters;
  // Totals are filter-wide, so every page carries the same ones.
  return {
    ...inf,
    pages: inf.pages.map((p, i) => {
      const patched = patchPage(p, f, prev, next, {
        first: i === 0,
        last: i === inf.pages.length - 1,
      });
      // Keep the row on only one page.
      if (
        i > 0 &&
        next &&
        inf.pages.slice(0, i).some((q) => q.items.some((x) => x.id === next.id))
      )
        return {
          ...patched,
          items: patched.items.filter((x) => x.id !== next.id),
        };
      return patched;
    }),
  };
}

const time = (d: unknown) => new Date(String(d)).getTime() || 0;

/** The freshest cached copy of a transaction, to find what an edit or delete
 * replaces. Lists that aren't on screen aren't refetched after a sync, so
 * they can hold an older copy: the newest `updatedAt` wins. */
export function findTxn(qc: QueryClient, id: number): Txn | null {
  let best: Txn | null = null;
  for (const [, data] of qc.getQueriesData<unknown>({
    queryKey: qk.transactions.all,
  })) {
    const pages =
      (data as Infinite<TxnPage>)?.pages ??
      ((data as TxnPage)?.items ? [data as TxnPage] : []);
    for (const p of pages) {
      const hit = p.items.find((t) => t.id === id);
      if (hit && (!best || time(hit.updatedAt) > time(best.updatedAt)))
        best = hit;
    }
  }
  return best;
}

/* ----------------------------- transfers ----------------------------- */

export function patchTransferQuery(
  key: QueryKey,
  data: unknown,
  prev: Transfer | null,
  next: Transfer | null,
) {
  if (data === undefined || key[0] !== qk.accounts.all[0]) return data;
  if (key[1] !== "transfers")
    return patchBalancesQuery(key, data, transferBalanceDeltas(prev, next));
  const list = data as Transfer[];
  const id = prev?.id ?? next?.id;
  const rest = list.filter((t) => t.id !== id);
  const scope = key[2];
  if (
    next &&
    (scope === "all" || next.from.id === scope || next.to.id === scope)
  )
    return [next, ...rest];
  return rest;
}

export function findTransfer(qc: QueryClient, id: number): Transfer | null {
  for (const [, data] of qc.getQueriesData<Transfer[]>({
    queryKey: qk.accounts.transfersAll,
  })) {
    const hit = data?.find((t) => t.id === id);
    if (hit) return hit;
  }
  return null;
}

/* ------------------------------- splits ------------------------------- */

export function patchSplitQuery(
  key: QueryKey,
  data: unknown,
  prev: Split | null,
  next: Split | null,
) {
  if (data === undefined || key[0] !== qk.splits.all[0]) return data;
  const id = prev?.id ?? next?.id;
  if (key[1] === "list") {
    const list = data as Split[];
    const i = list.findIndex((s) => s.id === id);
    if (!next) return list.filter((s) => s.id !== id);
    if (i >= 0) return list.map((s) => (s.id === id ? next : s));
    return [next, ...list];
  }
  if (key[1] === id && next) return next;
  return data;
}

export function findSplit(qc: QueryClient, id: number): Split | null {
  const detail = qc.getQueryData<Split>(qk.splits.detail(id));
  const listed =
    qc.getQueryData<Split[]>(qk.splits.list)?.find((s) => s.id === id) ?? null;
  if (!detail || !listed) return detail ?? listed;
  return time(listed.updatedAt) > time(detail.updatedAt) ? listed : detail;
}

/* ------------------------------ applying ------------------------------ */

type Change =
  | { entity: "txn"; prev: Txn | null; next: Txn | null }
  | { entity: "transfer"; prev: Transfer | null; next: Transfer | null }
  | { entity: "split"; prev: Split | null; next: Split | null };

const PREFIX: Record<Change["entity"], readonly QueryKey[]> = {
  txn: [qk.transactions.all, qk.accounts.all],
  transfer: [qk.accounts.all],
  split: [qk.splits.all],
};

function patchQuery(key: QueryKey, data: unknown, c: Change) {
  if (c.entity === "txn") return patchTxnQuery(key, data, c.prev, c.next);
  if (c.entity === "transfer")
    return patchTransferQuery(key, data, c.prev, c.next);
  return patchSplitQuery(key, data, c.prev, c.next);
}

/** Applies a change to every cached query it touches. */
export function applyChange(qc: QueryClient, c: Change) {
  for (const queryKey of PREFIX[c.entity])
    for (const [key, data] of qc.getQueriesData<unknown>({ queryKey })) {
      const next = patchQuery(key, data, c);
      if (next !== data) qc.setQueryData(key, next);
    }
}

/** The change an op makes relative to the server's state (its `prev`). */
export function changeOf(qc: QueryClient, op: Op): Change | null {
  switch (op.kind) {
    case "txn.create":
      return {
        entity: "txn",
        prev: null,
        next: buildTxn(qc, op.tempId, op.body, null, op.opId),
      };
    case "txn.update":
      return {
        entity: "txn",
        prev: op.prev,
        next: buildTxn(qc, op.id, op.body, op.prev),
      };
    case "txn.delete":
      return op.prev ? { entity: "txn", prev: op.prev, next: null } : null;
    case "transfer.create":
      return {
        entity: "transfer",
        prev: null,
        next: buildTransfer(qc, op.tempId, op.body),
      };
    case "transfer.delete":
      return op.prev ? { entity: "transfer", prev: op.prev, next: null } : null;
    case "split.create":
      return {
        entity: "split",
        prev: null,
        next: buildSplit(qc, op.tempId, op.body),
      };
    case "split.update":
      return {
        entity: "split",
        prev: op.prev,
        next: buildSplit(qc, op.id, op.body, op.prev),
      };
    case "split.delete":
      return op.prev ? { entity: "split", prev: op.prev, next: null } : null;
    default:
      return null;
  }
}

/** Fresh server data for one query with still-pending ops replayed on top.
 * A create the server already has (same clientId in the data) is skipped. */
export function overlayPending(
  qc: QueryClient,
  key: QueryKey,
  data: unknown,
  ops: Op[],
) {
  const root = String(key[0]);
  let out = data;
  for (const op of ops) {
    if (op.kind === "txn.create" && hasClientId(out, op.opId)) continue;
    const c = changeOf(qc, op);
    if (!c || !PREFIX[c.entity].some((p) => p[0] === root)) continue;
    out = patchQuery(key, out, c);
  }
  return out;
}

function hasClientId(data: unknown, clientId: string) {
  const pages =
    (data as Infinite<TxnPage>)?.pages ??
    ((data as TxnPage)?.items ? [data as TxnPage] : []);
  return pages.some((p) => p.items.some((t) => t.clientId === clientId));
}
