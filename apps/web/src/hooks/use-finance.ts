import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { api, call, callMsg } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { useOutbox } from "@/lib/offline/outbox";
import { queueDeleteTxn, queueSaveTxn, txnInputOf } from "@/lib/offline/queue";

export type TxnType = "credit" | "debit";
export type Period = "day" | "week" | "month" | "year" | "custom";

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

/* ---------- queries ---------- */

export const useCategories = () =>
  useQuery({
    queryKey: ["categories"],
    queryFn: () => call(api.categories.get()),
    staleTime: 5 * 60_000,
  });
export type Category = NonNullable<
  ReturnType<typeof useCategories>["data"]
>[number];

export const useTransactions = (filters: TxnFilters) =>
  useInfiniteQuery({
    queryKey: ["transactions", filters],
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
    queryKey: ["transactions", "page", filters, page],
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
    queryKey: ["transactions", "summary", filters, previous],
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

export const useSummary = (q: {
  period: Period;
  date?: string;
  from?: string;
  to?: string;
  accountId?: number;
  eventId?: number;
  bookId?: number;
}) =>
  useQuery({
    queryKey: ["reports", "summary", q],
    queryFn: () => call(api.reports.summary.get({ query: q })),
    placeholderData: keepPreviousData,
    enabled: q.period !== "custom" || (!!q.from && !!q.to),
  });
export type Summary = NonNullable<ReturnType<typeof useSummary>["data"]>;

export const useCalendar = (
  month: string,
  accountId?: number,
  bookId?: number,
) =>
  useQuery({
    queryKey: ["reports", "calendar", month, accountId, bookId],
    queryFn: () =>
      call(api.reports.calendar.get({ query: { month, accountId, bookId } })),
    placeholderData: keepPreviousData,
  });

/** Foreign → INR rate for a date (today = live). */
export const useFxRate = (currency: Currency, date: string) =>
  useQuery({
    queryKey: ["fx", currency, date],
    queryFn: () =>
      call(api.fx.rate.get({ query: { currency: currency as "USD", date } })),
    enabled: currency !== "INR" && /^\d{4}-\d{2}-\d{2}$/.test(date),
    staleTime: 30 * 60_000,
    placeholderData: keepPreviousData,
  });

export const useBalance = () =>
  useQuery({
    queryKey: ["reports", "balance"],
    queryFn: () => call(api.reports.balance.get()),
  });

export const useBudgets = (month?: string, bookId?: number) =>
  useQuery({
    queryKey: ["budgets", month ?? "current", bookId],
    queryFn: () => call(api.budgets.get({ query: { month, bookId } })),
    placeholderData: keepPreviousData,
  });

export const useRecurring = () =>
  useQuery({
    queryKey: ["recurring"],
    queryFn: () => call(api.recurring.get()),
  });
export type RecurringRule = NonNullable<
  ReturnType<typeof useRecurring>["data"]
>[number];

/** Recurring entries other users shared with me, waiting for an answer. */
export const useSharedRecurring = () =>
  useQuery({
    queryKey: ["recurring", "shared"],
    queryFn: () => call(api.recurring.shared.get()),
  });
export type SharedRecurring = NonNullable<
  ReturnType<typeof useSharedRecurring>["data"]
>[number];
export type RecurringShare = RecurringRule["shares"][number];

export const useGoals = () =>
  useQuery({ queryKey: ["goals"], queryFn: () => call(api.goals.get()) });
export type Goal = NonNullable<ReturnType<typeof useGoals>["data"]>[number];

/* ---------- mutations ---------- */

/** Anything that changes money invalidates every derived view. */
function useInvalidate() {
  const qc = useQueryClient();
  return (...keys: string[]) =>
    Promise.all(
      (keys.length
        ? keys
        : [
            "transactions",
            "reports",
            "budgets",
            "categories",
            "recurring",
            "accounts",
            "events",
            "books",
          ]
      ).map((k) => qc.invalidateQueries({ queryKey: [k] })),
    );
}

function onError(e: Error) {
  haptic("error");
  toast.error(e.message);
}

/** Toast for a change that went into the outbox. */
export function savedToast(
  message: string,
  opts?: Parameters<typeof toast.success>[1],
) {
  haptic("success");
  toast.success(message, {
    ...opts,
    description:
      navigator.onLine && useOutbox.getState().online
        ? opts?.description
        : "Saved on this device. It syncs when you're back online.",
  });
}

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

export type CategoryInput = {
  name: string;
  type: TxnType;
  icon: string;
  color: string;
};

export function useSaveCategory() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, type, ...rest }: CategoryInput & { id?: number }) =>
      callMsg(
        id
          ? api.categories({ id }).patch(rest)
          : api.categories.post({ ...rest, type }),
      ),
    onSuccess: ({ message }) => {
      toast.success(message);
      invalidate();
    },
    onError,
  });
}

export function useDeleteCategory() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, reassignTo }: { id: number; reassignTo?: number }) =>
      callMsg(
        api
          .categories({ id })
          .delete(undefined, { query: reassignTo ? { reassignTo } : {} }),
      ),
    onSuccess: ({ message }) => {
      toast.success(message);
      invalidate();
    },
    onError,
  });
}

export function useSaveBudget() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (b: { categoryId: number; amount: number }) =>
      callMsg(api.budgets.put(b)),
    onSuccess: ({ message }) => {
      toast.success(message);
      invalidate("budgets");
    },
    onError,
  });
}

export function useDeleteBudget() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => callMsg(api.budgets({ id }).delete()),
    onSuccess: ({ message }) => {
      toast.success(message);
      invalidate("budgets");
    },
    onError,
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: {
      name?: string;
      username?: string;
      taggedExpenses?: "manual" | "auto";
      monthlyBudget?: number | null;
      upiId?: string | null;
    }) => callMsg(api.profile.patch(b)),
    onSuccess: ({ message, data }) => {
      toast.success(message);
      qc.setQueryData(["auth", "me"], data);
      qc.invalidateQueries({ queryKey: ["budgets"] });
    },
    onError,
  });
}

export type RecurringInput = {
  type: TxnType;
  amount: number;
  categoryId: number;
  accountId?: number;
  bookId?: number;
  note?: string | null;
  frequency: "daily" | "weekly" | "monthly" | "yearly";
  startDate: string;
  endDate?: string | null;
  reminder?: "default" | "custom" | "off";
  reminderDaysBefore?: number | null;
  reminderTime?: string | null;
  reminderCadence?: "daily" | "once" | null;
};

export function useSaveRecurring() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({
      id,
      ...body
    }: Partial<RecurringInput> & {
      id?: number;
      status?: "active" | "paused";
    }) => {
      if (id) return callMsg(api.recurring({ id }).patch(body));
      return callMsg(api.recurring.post(body as RecurringInput));
    },
    onSuccess: ({ message }) => {
      toast.success(message);
      invalidate();
    },
    onError,
  });
}

export function useDeleteRecurring() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => callMsg(api.recurring({ id }).delete()),
    onSuccess: ({ message }) => {
      toast.success(message);
      invalidate("recurring");
    },
    onError,
  });
}

export function useAnswerRecurringShare() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({
      id,
      accept,
      ...body
    }: {
      id: number;
      accept: boolean;
      categoryId?: number;
      accountId?: number;
      bookId?: number;
    }): Promise<{ message: string }> =>
      accept
        ? callMsg(api.recurring.shared({ id }).accept.post(body))
        : callMsg(api.recurring.shared({ id }).decline.post()),
    onSuccess: ({ message }) => {
      toast.success(message);
      invalidate();
    },
    onError,
  });
}

export function useSaveRecurringShares() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({
      id,
      shares,
    }: {
      id: number;
      shares: { personId: number; amount: number; reinvite?: boolean }[];
    }) => callMsg(api.recurring({ id }).shares.put({ shares })),
    onSuccess: ({ message }) => {
      toast.success(message);
      invalidate("recurring");
    },
    onError,
  });
}

export type GoalInput = {
  name: string;
  target: number;
  targetDate?: string | null;
  color: string;
  icon: string;
};

export function useSaveGoal() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, ...body }: GoalInput & { id?: number }) => {
      if (id) return callMsg(api.goals({ id }).patch(body));
      return callMsg(api.goals.post(body));
    },
    onSuccess: ({ message }) => {
      toast.success(message);
      invalidate("goals");
    },
    onError,
  });
}

export function useDeleteGoal() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => callMsg(api.goals({ id }).delete()),
    onSuccess: ({ message }) => {
      toast.success(message);
      invalidate("goals");
    },
    onError,
  });
}

export function useGoalContribution() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: number;
      amount: number;
      date?: string;
      note?: string | null;
    }) => callMsg(api.goals({ id }).contributions.post(body)),
    onSuccess: ({ message }) => {
      toast.success(message);
      invalidate("goals");
    },
    onError,
  });
}
