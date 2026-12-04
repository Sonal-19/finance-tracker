import {
  type InfiniteData,
  useInfiniteQuery,
  useQuery,
} from "@tanstack/react-query";
import { useCallback } from "react";
import { api, call } from "./api";
import { haptic } from "./haptics";
import {
  overlayTxns,
  pendingTxn,
  queueDeleteTxn,
  queueSaveTxn,
  useOutbox,
} from "./outbox";

const PAGE = 50;

export const useMe = () =>
  useQuery({ queryKey: ["me"], queryFn: () => call(api.auth.me.get()) });

/** This month's income, spending and categories (counted books only). */
export const useMonthSummary = () =>
  useQuery({
    queryKey: ["reports", "summary", "month"],
    queryFn: () =>
      call(api.reports.summary.get({ query: { period: "month" } })),
  });

/** Today, same books as the month (for the widgets and Live Activity). */
export const useTodaySummary = () =>
  useQuery({
    queryKey: ["reports", "summary", "day"],
    queryFn: () => call(api.reports.summary.get({ query: { period: "day" } })),
  });

export const useTotalBalance = () =>
  useQuery({
    queryKey: ["reports", "balance"],
    queryFn: () => call(api.reports.balance.get()),
  });

export const useBudget = () =>
  useQuery({
    queryKey: ["budgets"],
    queryFn: () => call(api.budgets.get({ query: {} })),
  });

export const useCategories = () =>
  useQuery({
    queryKey: ["categories"],
    queryFn: () => call(api.categories.get()),
    staleTime: 5 * 60_000,
  });

export const useAccounts = () =>
  useQuery({
    queryKey: ["accounts"],
    queryFn: () => call(api.accounts.get()),
    staleTime: 5 * 60_000,
  });

/** The list from the server with this device's queued changes on top
 * (new rows marked `_sync: "pending"`), so it reads the same offline. */
export function useTransactions() {
  const ops = useOutbox((s) => s.ops);
  const idMap = useOutbox((s) => s.idMap);
  const select = useCallback(
    (d: InfiniteData<TxnPage>) => ({
      ...d,
      pages: d.pages.map((p, i) =>
        p ? { ...p, items: overlayTxns(p.items, ops, idMap, i === 0) } : p,
      ),
    }),
    [ops, idMap],
  );
  return useInfiniteQuery({
    queryKey: ["transactions", "infinite"],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      call(api.transactions.get({ query: { limit: PAGE, offset: pageParam } })),
    getNextPageParam: (last, _all, offset) =>
      last?.hasMore ? offset + PAGE : undefined,
    select,
  });
}

/** One transaction: from the server, or the queued one made offline. */
export function useTransaction(id: number) {
  const ops = useOutbox((s) => s.ops);
  const real = id > 0 ? id : (useOutbox.getState().idMap[id] ?? 0);
  const q = useQuery({
    queryKey: ["transactions", "one", real],
    queryFn: () => call(api.transactions({ id: real }).get()),
    enabled: Number.isFinite(real) && real > 0,
  });
  const local = ops.find(
    (o) =>
      (o.kind === "txn.create" && o.tempId === id) ||
      (o.kind === "txn.update" && o.id === id),
  );
  if (
    local &&
    "body" in local &&
    (local.kind === "txn.create" || local.kind === "txn.update")
  )
    return { ...q, data: pendingTxn<Txn>(id, local.body, q.data ?? undefined) };
  return q;
}

type TxnPage = Awaited<ReturnType<typeof fetchPage>>;
export type Txn = NonNullable<
  Awaited<ReturnType<typeof fetchPage>>
>["items"][number];
const fetchPage = () => call(api.transactions.get({ query: {} }));

export type Category = NonNullable<
  Awaited<ReturnType<typeof fetchCategories>>
>[number];
const fetchCategories = () => call(api.categories.get());

export type TxnInput = {
  type: "credit" | "debit";
  amount: number;
  categoryId: number;
  accountId?: number;
  bookId?: number;
  date: string;
  note?: string | null;
};

/** Queued, shown at once, sent when there's a connection. */
export function useSaveTransaction() {
  return {
    save: ({
      id,
      updatedAt,
      ...body
    }: TxnInput & { id?: number; updatedAt?: string }) => {
      queueSaveTxn(body, id ? { id, base: updatedAt } : undefined);
      haptic("success");
    },
  };
}

export function useDeleteTransaction() {
  return {
    mutate: (id: number) => {
      queueDeleteTxn(id);
      haptic("success");
    },
  };
}
