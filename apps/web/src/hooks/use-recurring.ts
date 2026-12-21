import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, call, callMsg } from "@/lib/api";
import { onError } from "@/lib/mutation-feedback";
import { qk } from "@/lib/query-keys";

import { useInvalidate } from "./use-invalidate";
import type { TxnType } from "./use-transactions";

export const useRecurring = () =>
  useQuery({
    queryKey: qk.recurring.all,
    queryFn: () => call(api.recurring.get()),
  });

export type RecurringRule = NonNullable<
  ReturnType<typeof useRecurring>["data"]
>[number];

/** Recurring entries other users shared with me, waiting for an answer. */
export const useSharedRecurring = () =>
  useQuery({
    queryKey: qk.recurring.shared,
    queryFn: () => call(api.recurring.shared.get()),
  });

export type SharedRecurring = NonNullable<
  ReturnType<typeof useSharedRecurring>["data"]
>[number];

export type RecurringShare = RecurringRule["shares"][number];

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
      invalidate([qk.recurring.all]);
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
      invalidate([qk.recurring.all]);
    },
    onError,
  });
}
