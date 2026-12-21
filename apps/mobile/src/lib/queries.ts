import {
  type InfiniteData,
  useInfiniteQuery,
  useQuery,
} from "@tanstack/react-query";
import { useCallback } from "react";

import { api, call } from "./api";
import { queryClient } from "./cache";
import { haptic } from "./haptics";
import {
  localApi,
  localReady,
  type LocalTxnFilters,
  localWrite,
} from "./local";
import {
  overlayTxns,
  pendingTxn,
  queueDeleteTxn,
  queueSaveTxn,
  useOutbox,
} from "./outbox";
import { isGuest } from "./session";

/**
 * Every read answers from the device in account-free mode (`lib/local.ts`,
 * same shapes as the API) and from the API otherwise. The cast keeps the
 * hooks typed by the API, which the local answers mirror.
 */
async function either<T>(remote: () => Promise<T>, local: () => unknown) {
  if (!isGuest()) return remote();
  await localReady();
  return local() as T;
}

/** After a change on the device: refresh everything that shows it. */
export const refreshLocal = () =>
  Promise.all(
    [
      "transactions",
      "reports",
      "budgets",
      "categories",
      "accounts",
      "books",
      "me",
    ].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
  );

const PAGE = 50;

/** One page of the plain transaction list; its rows are `Txn`. */
const fetchPage = (offset = 0, bookId?: number) =>
  call(api.transactions.get({ query: { limit: PAGE, offset, bookId } }));
const fetchCategories = () => call(api.categories.get());

export const useMe = () =>
  useQuery({
    queryKey: ["me"],
    queryFn: () => either(() => call(api.auth.me.get()), localApi.me),
  });

/** Query key tail for Home's book switcher: nothing for all books, so the
 * widgets (which always show all books) share the same cache entry. */
const bookKey = (bookId?: number) => (bookId ? [bookId] : []);

/** This month's income, spending and categories: one book, else the
 * counted books only. */
export const useMonthSummary = (bookId?: number) =>
  useQuery({
    queryKey: ["reports", "summary", "month", ...bookKey(bookId)],
    queryFn: () =>
      either(
        () =>
          call(api.reports.summary.get({ query: { period: "month", bookId } })),
        () => localApi.summary("month", bookId),
      ),
  });

/** Today, same books as the month (for the widgets and Live Activity). */
export const useTodaySummary = (bookId?: number) =>
  useQuery({
    queryKey: ["reports", "summary", "day", ...bookKey(bookId)],
    queryFn: () =>
      either(
        () =>
          call(api.reports.summary.get({ query: { period: "day", bookId } })),
        () => localApi.summary("day", bookId),
      ),
  });

export const useTotalBalance = () =>
  useQuery({
    queryKey: ["reports", "balance"],
    queryFn: () =>
      either(() => call(api.reports.balance.get()), localApi.balance),
  });

export const useBudget = (bookId?: number) =>
  useQuery({
    queryKey: ["budgets", ...bookKey(bookId)],
    queryFn: () =>
      either(
        () => call(api.budgets.get({ query: { bookId } })),
        () => localApi.budgets(bookId),
      ),
  });

export const useCategories = () =>
  useQuery({
    queryKey: ["categories"],
    queryFn: () => either(fetchCategories, localApi.categories),
    staleTime: 5 * 60_000,
  });

export const useAccounts = () =>
  useQuery({
    queryKey: ["accounts"],
    queryFn: () => either(() => call(api.accounts.get()), localApi.accounts),
    staleTime: 5 * 60_000,
  });

/** The list from the server with this device's queued changes on top
 * (new rows marked `_sync: "pending"`), so it reads the same offline.
 * `bookId` narrows it to one book (Home's switcher). */
export function useTransactions(bookId?: number) {
  const ops = useOutbox((s) => s.ops);
  const idMap = useOutbox((s) => s.idMap);
  const select = useCallback(
    (d: InfiniteData<TxnPage>) => ({
      ...d,
      pages: d.pages.map((p, i) =>
        p
          ? {
              ...p,
              items: overlayTxns(p.items, ops, idMap, i === 0).filter(
                (t) => !bookId || t.book?.id === bookId,
              ),
            }
          : p,
      ),
    }),
    [ops, idMap, bookId],
  );
  return useInfiniteQuery({
    queryKey: ["transactions", "infinite", ...bookKey(bookId)],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      either(
        () => fetchPage(pageParam, bookId),
        () => localApi.transactions(pageParam, PAGE, bookId),
      ),
    getNextPageParam: (last, _all, offset) =>
      last?.hasMore ? offset + PAGE : undefined,
    select,
  });
}

/** The Transactions tab's filters (the API's `filterQuery`; every book
 * unless `bookId`). */
export type TxnFilters = LocalTxnFilters;

const LIST_PAGE = 100;

/**
 * The Transactions tab's list for one period and its filters, with this
 * device's queued changes on top (only the ones that fall in the period).
 */
export function useTxnList(f: TxnFilters) {
  const ops = useOutbox((s) => s.ops);
  const idMap = useOutbox((s) => s.idMap);
  const select = useCallback(
    (d: InfiniteData<TxnPage>) => ({
      ...d,
      pages: d.pages.map((p, i) =>
        p
          ? {
              ...p,
              items: overlayTxns(p.items, ops, idMap, i === 0).filter(
                (t) =>
                  (!f.from || t.date >= f.from) &&
                  (!f.to || t.date <= f.to) &&
                  (!f.type || t.type === f.type) &&
                  (!f.bookId || t.book?.id === f.bookId) &&
                  (!f.categoryIds ||
                    f.categoryIds.split(",").includes(String(t.category.id))),
              ),
            }
          : p,
      ),
    }),
    [ops, idMap, f.from, f.to, f.type, f.bookId, f.categoryIds],
  );
  return useInfiniteQuery({
    queryKey: ["transactions", "list", f],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      either(
        () =>
          call(
            api.transactions.get({
              query: { ...f, limit: LIST_PAGE, offset: pageParam },
            }),
          ),
        () => localApi.txnList(f, pageParam, LIST_PAGE),
      ),
    getNextPageParam: (last, _all, offset) =>
      last?.hasMore ? offset + LIST_PAGE : undefined,
    placeholderData: (prev) => prev,
    select,
  });
}

/** Totals, a bar per day and the categories of everything `f` matches,
 * plus the totals over `previous` to compare with. */
export function useTxnSummary(
  f: TxnFilters,
  previous?: { from: string; to: string },
) {
  return useQuery({
    queryKey: ["transactions", "summary", f, previous ?? null],
    queryFn: () =>
      either(
        () =>
          call(
            api.transactions.summary.get({
              query: {
                ...f,
                ...(previous
                  ? { prevFrom: previous.from, prevTo: previous.to }
                  : {}),
              },
            }),
          ),
        () => localApi.txnSummary(f, previous),
      ),
    placeholderData: (prev) => prev,
  });
}

/** One transaction: from the server, or the queued one made offline. */
export function useTransaction(id: number) {
  const ops = useOutbox((s) => s.ops);
  const real = id > 0 ? id : (useOutbox.getState().idMap[id] ?? 0);
  const q = useQuery({
    queryKey: ["transactions", "one", real],
    queryFn: () =>
      either(
        () => call(api.transactions({ id: real }).get()),
        () => localApi.transaction(real),
      ),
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

export type Category = NonNullable<
  Awaited<ReturnType<typeof fetchCategories>>
>[number];

export type TxnInput = {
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

/** Queued, shown at once, sent when there's a connection. Returns the
 * row's id (a negative temp id until the server has it), or null for a
 * guest (their rows live on the phone). */
export function useSaveTransaction() {
  return {
    save: ({
      id,
      updatedAt,
      ...body
    }: TxnInput & { id?: number; updatedAt?: string }): number | null => {
      haptic("success");
      if (isGuest()) {
        localWrite.saveTxn(body, id);
        void refreshLocal();
        return null;
      }
      const op = queueSaveTxn(body, id ? { id, base: updatedAt } : undefined);
      return "tempId" in op ? op.tempId : (id ?? null);
    },
  };
}

export function useDeleteTransaction() {
  return {
    mutate: (id: number) => {
      if (isGuest()) {
        localWrite.deleteTxn(id);
        void refreshLocal();
      } else queueDeleteTxn(id);
      haptic("success");
    },
  };
}
