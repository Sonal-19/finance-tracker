import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, call, callMsg } from "@/lib/api";
import { onError } from "@/lib/mutation-feedback";
import { qk } from "@/lib/query-keys";

import { useInvalidate } from "./use-invalidate";
import type { TxnType } from "./use-transactions";

/* ---------- queries ---------- */

export const useCategories = () =>
  useQuery({
    queryKey: qk.categories.all,
    queryFn: () => call(api.categories.get()),
    staleTime: 5 * 60_000,
  });

export type Category = NonNullable<
  ReturnType<typeof useCategories>["data"]
>[number];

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
