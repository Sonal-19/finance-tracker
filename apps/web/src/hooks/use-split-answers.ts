import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, call, callMsg } from "@/lib/api";
import { onError } from "@/lib/mutation-feedback";
import { invalidate, qk } from "@/lib/query-keys";

// What people on SpentOwl ask each other: confirm a payment, agree to a bill
// or dispute it, and how one person's new bills are handled. All need a
// connection (money moves only on the server's answer).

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
      // An open chat's cards and balance (chat keeps its keys to itself).
      ["chat"],
    ]);
}

/** Payments waiting for my confirmation, and mine waiting for others. */
export const usePendingSettlements = () =>
  useQuery({
    queryKey: qk.settlements.pending,
    queryFn: () => call(api.settlements.pending.get()),
  });
export type PendingSettlements = NonNullable<
  ReturnType<typeof usePendingSettlements>["data"]
>;
export type PendingSettlement = PendingSettlements["toConfirm"][number];

/** The one who was paid says whether the money arrived. */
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
    // Refused = answered elsewhere already: show that.
    onSettled: refresh,
  });
}

/** Agree to a bill that was waiting for me: it counts from now on. */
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

/** Dispute a bill from outside its chat (there it goes through the outbox). */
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

/** How this person's new bills are handled. */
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
