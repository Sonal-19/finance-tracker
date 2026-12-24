import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert } from "react-native";

import { api, call } from "./api";
import { haptic } from "./haptics";
import { promptText } from "./prompt";
import { useIsGuest } from "./session";

const TOUCHED = [
  "people",
  "split-groups",
  "splits",
  "settlements",
  "chat",
  "transactions",
  "reports",
  "budgets",
  "accounts",
];

function useAnswer<V>(title: string, fn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => haptic("success"),
    onError: (e: Error) => {
      haptic("error");
      Alert.alert(title, e.message);
    },
    onSettled: () =>
      Promise.all(TOUCHED.map((k) => qc.invalidateQueries({ queryKey: [k] }))),
  });
}

export const usePendingSettlements = () =>
  useQuery({
    queryKey: ["settlements", "pending"],
    queryFn: () => call(api.settlements.pending.get()),
    enabled: !useIsGuest(),
  });

export const useSharedSplits = () =>
  useQuery({
    queryKey: ["splits", "shared"],
    queryFn: () => call(api.splits.shared.get()),
    enabled: !useIsGuest(),
  });

export const useAnswerSettlement = () =>
  useAnswer(
    "Couldn't answer",
    ({ id, answer }: { id: number; answer: "confirm" | "reject" }) =>
      answer === "confirm"
        ? call(api.settlements({ id }).confirm.post())
        : call(api.settlements({ id }).reject.post()),
  );

export const useAgreeSplit = () =>
  useAnswer("Couldn't agree", (id: number) =>
    call(api.splits.shared({ id }).decision.put({ decision: "added" })),
  );

export const useWithdrawDispute = () =>
  useAnswer("Couldn't withdraw the dispute", (id: number) =>
    call(api.chat.splits({ id }).dispute.withdraw.post()),
  );

export const useResolveDispute = () =>
  useAnswer(
    "Couldn't resolve the dispute",
    ({ id, userId }: { id: number; userId: number }) =>
      call(api.chat.splits({ id }).disputes({ userId }).resolve.post()),
  );

export function useDisputeSplit() {
  const send = useAnswer(
    "Couldn't send the dispute",
    ({ id, reason }: { id: number; reason: string }) =>
      call(api.chat.splits({ id }).dispute.post({ reason })),
  );
  return {
    isPending: send.isPending,
    ask: (bill: { id: number; description: string }, owner: string) =>
      promptText({
        title: "Dispute this bill",
        message: `What's wrong with “${bill.description}”? ${owner} will be told and can fix it.`,
        submitLabel: "Send",
        onSubmit: (text) => {
          const reason = text.trim();
          if (reason.length < 2)
            Alert.alert("Say what's wrong", "A few words are enough.");
          else send.mutate({ id: bill.id, reason: reason.slice(0, 500) });
        },
      }),
  };
}

export type SplitMode = "trusted" | "agree";

export const useSetSplitMode = (personId: number) =>
  useAnswer("Couldn't save", (splitMode: SplitMode) =>
    call(api.people({ id: personId }).patch({ splitMode })),
  );
