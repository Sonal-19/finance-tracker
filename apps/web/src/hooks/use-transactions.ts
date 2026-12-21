import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
} from "@tanstack/react-query";

import { api, call } from "@/lib/api";
import { onError, savedToast } from "@/lib/mutation-feedback";
import { queueDeleteTxn, queueSaveTxn, txnInputOf } from "@/lib/offline/queue";
import { qk } from "@/lib/query-keys";

export type TxnType = "credit" | "debit";

export type TxnFilters = {
  type?: TxnType;
  categoryIds?: string;
  accountId?: number;
  bookId?: number;
  /** 0 = not in any event */
  eventId?: number;
  from?: string;
  to?: string;
  q?: string;
};

const PAGE = 30;

export const useTransactions = (filters: TxnFilters) =>
  useInfiniteQuery({
    queryKey: qk.transactions.list(filters),
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      call(
        api.transactions.get({
          query: { ...filters, limit: PAGE, offset: pageParam },
        }),
      ),
    getNextPageParam: (last, pages) =>
      last.hasMore ? pages.length * PAGE : undefined,
    placeholderData: keepPreviousData,
  });

export type Txn = NonNullable<
  ReturnType<typeof useTransactions>["data"]
>["pages"][number]["items"][number];

/** The transactions page shows one period at a time, this many per page. */
export const TXN_PAGE_SIZE = 100;

/** One numbered page (1-based) of the filtered transactions. */
export const useTransactionsPage = (filters: TxnFilters, page: number) =>
  useQuery({
    queryKey: qk.transactions.page(filters, page),
    queryFn: () =>
      call(
        api.transactions.get({
          query: {
            ...filters,
            limit: TXN_PAGE_SIZE,
            offset: (page - 1) * TXN_PAGE_SIZE,
          },
        }),
      ),
    placeholderData: keepPreviousData,
  });

/** Totals, daily totals and categories for everything the filters match. */
export const useTransactionsSummary = (
  filters: TxnFilters,
  previous?: { from: string; to: string },
) =>
  useQuery({
    queryKey: qk.transactions.summary(filters, previous),
    queryFn: () =>
      call(
        api.transactions.summary.get({
          query: { ...filters, prevFrom: previous?.from, prevTo: previous?.to },
        }),
      ),
    placeholderData: keepPreviousData,
  });

export type TxnSummary = NonNullable<
  ReturnType<typeof useTransactionsSummary>["data"]
>;

/** Foreign → INR rate for a date (today = live). */
export const useFxRate = (currency: Currency, date: string) =>
  useQuery({
    queryKey: qk.fx.rate(currency, date),
    queryFn: () =>
      call(api.fx.rate.get({ query: { currency: currency as "USD", date } })),
    enabled: currency !== "INR" && /^\d{4}-\d{2}-\d{2}$/.test(date),
    staleTime: 30 * 60_000,
    placeholderData: keepPreviousData,
  });

export type Currency = "INR" | "USD";

export type TxnInput = {
  type: TxnType;
  /** In `currency`; the server converts to INR before saving. */
  amount: number;
  currency?: Currency;
  /** Manual exchange rate; omitted = the day's market rate. */
  fxRate?: number;
  categoryId: number;
  date: string;
  accountId?: number;
  bookId?: number;
  eventId?: number | null;
  note?: string | null;
};

/** Saves straight away on this device and syncs in the background (works
 * offline). `files` are attached once the entry reaches the server. */
export function useSaveTransaction() {
  return useMutation({
    mutationFn: async ({
      files,
      ...input
    }: TxnInput & { id?: number; files?: File[] }) => ({
      data: queueSaveTxn(input, files),
      message: input.id ? "Transaction updated" : "Transaction added",
    }),
    onSuccess: ({ message }) => savedToast(message),
    onError,
  });
}

export function useDeleteTransaction() {
  return useMutation({
    mutationFn: async (id: number) => queueDeleteTxn(id),
    onSuccess: (removed) =>
      savedToast("Transaction deleted", {
        action: removed
          ? {
              label: "Undo",
              onClick: () => queueSaveTxn(txnInputOf(removed)),
            }
          : undefined,
      }),
    onError,
  });
}
