import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { api, call } from "./api";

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

export const useTotalBalance = () =>
  useQuery({
    queryKey: ["reports", "balance"],
    queryFn: () => call(api.reports.balance.get()),
  });

export const useTransactions = () =>
  useInfiniteQuery({
    queryKey: ["transactions", "infinite"],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      call(api.transactions.get({ query: { limit: PAGE, offset: pageParam } })),
    getNextPageParam: (last, _all, offset) =>
      last?.hasMore ? offset + PAGE : undefined,
  });

export type Txn = NonNullable<
  Awaited<ReturnType<typeof fetchPage>>
>["items"][number];
const fetchPage = () => call(api.transactions.get({ query: {} }));
