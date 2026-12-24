import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, call, callMsg } from "@/lib/api";
import { onError } from "@/lib/mutation-feedback";
import { invalidate, qk } from "@/lib/query-keys";

function useRefreshMoney() {
  const qc = useQueryClient();
  return () =>
    invalidate(qc, [
      qk.people.all,
      qk.splitGroups.all,
      qk.splits.all,
      qk.settlements.all,
      qk.transactions.all,
      qk.reports.all,
      qk.budgets.all,
      qk.accounts.all,
      ["chat"],
    ]);
}

export const usePendingSettlements = () =>
  useQuery({
    queryKey: qk.settlements.pending,
    queryFn: () => call(api.settlements.pending.get()),
  });
export type PendingSettlements = NonNullable<
  ReturnType<typeof usePendingSettlements>["data"]
>;
export type PendingSettlement = PendingSettlements["toConfirm"][number];

export function useAnswerSettlement() {
  const refresh = useRefreshMoney();
  return useMutation({
    mutationFn: ({
      id,
      answer,
    }: {
      id: number;
      answer: "confirm" | "reject";
    }) =>
      answer === "confirm"
        ? callMsg(api.settlements({ id }).confirm.post())
        : callMsg(api.settlements({ id }).reject.post()),
    onSuccess: ({ message }) => toast.success(message),
    onError,
    onSettled: refresh,
  });
}

export function useAgreeSplit() {
  const refresh = useRefreshMoney();
  return useMutation({
    mutationFn: (id: number) =>
      callMsg(api.splits.shared({ id }).decision.put({ decision: "added" })),
    onSuccess: ({ message }) => {
      toast.success(message);
      refresh();
    },
    onError,
  });
}

export function useDisputeSplit() {
  const refresh = useRefreshMoney();
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      call(api.chat.splits({ id }).dispute.post({ reason })),
    onSuccess: () => {
      toast.success("Dispute sent. Sort it out in the chat");
      refresh();
    },
    onError,
  });
}

export type SplitMode = "trusted" | "agree";

export function useSetSplitMode(personId: number) {
  const refresh = useRefreshMoney();
  return useMutation({
    mutationFn: (splitMode: SplitMode) =>
      callMsg(api.people({ id: personId }).patch({ splitMode })),
    onSuccess: ({ message }) => {
      toast.success(message);
      refresh();
    },
    onError,
  });
}
