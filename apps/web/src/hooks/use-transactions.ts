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

export const TXN_PAGE_SIZE = 100;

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
  amount: number;
  currency?: Currency;
  fxRate?: number;
  categoryId: number;
  date: string;
  accountId?: number;
  bookId?: number;
  eventId?: number | null;
  note?: string | null;
};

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
