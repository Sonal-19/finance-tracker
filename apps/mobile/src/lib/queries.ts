import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { uuid } from "expo";
import { api, call } from "./api";
import { haptic } from "./haptics";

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

export const useTransactions = () =>
  useInfiniteQuery({
    queryKey: ["transactions", "infinite"],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      call(api.transactions.get({ query: { limit: PAGE, offset: pageParam } })),
    getNextPageParam: (last, _all, offset) =>
      last?.hasMore ? offset + PAGE : undefined,
  });

export const useTransaction = (id: number) =>
  useQuery({
    queryKey: ["transactions", "one", id],
    queryFn: () => call(api.transactions({ id }).get()),
    enabled: Number.isFinite(id) && id > 0,
  });

export type Txn = NonNullable<
  Awaited<ReturnType<typeof fetchPage>>
>["items"][number];
const fetchPage = () => call(api.transactions.get({ query: {} }));

export type Category = NonNullable<
  Awaited<ReturnType<typeof fetchCategories>>
>[number];
const fetchCategories = () => call(api.categories.get());

/** Everything a money change can move. */
function invalidateMoney(qc: ReturnType<typeof useQueryClient>) {
  return Promise.all(
    ["transactions", "reports", "budgets", "accounts", "categories"].map(
      (key) => qc.invalidateQueries({ queryKey: [key] }),
    ),
  );
}

export type TxnInput = {
  type: "credit" | "debit";
  amount: number;
  categoryId: number;
  accountId?: number;
  date: string;
  note?: string | null;
};

export function useSaveTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      updatedAt,
      ...body
    }: TxnInput & { id?: number; updatedAt?: string }) =>
      id
        ? call(
            api.transactions({ id }).patch({
              ...body,
              baseUpdatedAt: updatedAt,
              editedAt: new Date().toISOString(),
            }),
          )
        : call(api.transactions.post({ ...body, clientId: uuid.v4() })),
    onSuccess: () => {
      haptic("success");
      return invalidateMoney(qc);
    },
    onError: () => haptic("error"),
  });
}

export function useDeleteTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => call(api.transactions({ id }).delete()),
    onMutate: async (id) => {
      // Drop the row at once; the refetch puts it back if the delete fails.
      await qc.cancelQueries({ queryKey: ["transactions", "infinite"] });
      qc.setQueryData<{ pages: { items: Txn[] }[] }>(
        ["transactions", "infinite"],
        (old) =>
          old && {
            ...old,
            pages: old.pages.map((p) =>
              p ? { ...p, items: p.items.filter((t) => t.id !== id) } : p,
            ),
          },
      );
    },
    onSuccess: () => haptic("success"),
    onError: () => haptic("error"),
    onSettled: () => invalidateMoney(qc),
  });
}
