import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, call, callMsg } from "@/lib/api";
import { onError } from "@/lib/mutation-feedback";
import { qk } from "@/lib/query-keys";

import { useInvalidate } from "./use-invalidate";

export const useBudgets = (month?: string, bookId?: number) =>
  useQuery({
    queryKey: qk.budgets.month(month, bookId),
    queryFn: () => call(api.budgets.get({ query: { month, bookId } })),
    placeholderData: keepPreviousData,
  });

export function useSaveBudget() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (b: { categoryId: number; amount: number }) =>
      callMsg(api.budgets.put(b)),
    onSuccess: ({ message }) => {
      toast.success(message);
      invalidate([qk.budgets.all]);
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
      invalidate([qk.budgets.all]);
    },
    onError,
  });
}
