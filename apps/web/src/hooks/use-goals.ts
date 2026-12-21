import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, call, callMsg } from "@/lib/api";
import { onError } from "@/lib/mutation-feedback";
import { qk } from "@/lib/query-keys";

import { useInvalidate } from "./use-invalidate";

export const useGoals = () =>
  useQuery({ queryKey: qk.goals.all, queryFn: () => call(api.goals.get()) });

export type Goal = NonNullable<ReturnType<typeof useGoals>["data"]>[number];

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
      invalidate([qk.goals.all]);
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
      invalidate([qk.goals.all]);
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
      invalidate([qk.goals.all]);
    },
    onError,
  });
}
