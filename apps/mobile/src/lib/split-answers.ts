import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert } from "react-native";

import { api, call } from "./api";
import { haptic } from "./haptics";
import { promptText } from "./prompt";
import { useIsGuest } from "./session";

/**
 * What people on SpentOwl ask each other: confirm a payment, agree to a bill
 * or dispute it, and how one person's new bills are handled. Same endpoints
 * and query keys as the web (`hooks/use-split-answers.ts`); all need a
 * connection, since money only moves on the server's answer.
 */

/** A bill or payment answered: balances, expenses and the chat's cards. */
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
    // Refused usually means it was answered elsewhere: show that.
    onSettled: () =>
      Promise.all(TOUCHED.map((k) => qc.invalidateQueries({ queryKey: [k] }))),
  });
}

/** Payments waiting for my confirmation, and mine waiting for others. */
export const usePendingSettlements = () =>
  useQuery({
    queryKey: ["settlements", "pending"],
    queryFn: () => call(api.settlements.pending.get()),
    enabled: !useIsGuest(),
  });

/** Bills others added with me on them. */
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

/** Agree to a bill that was waiting for me: it counts from now on. */
export const useAgreeSplit = () =>
  useAnswer("Couldn't agree", (id: number) =>
    call(api.splits.shared({ id }).decision.put({ decision: "added" })),
  );

export const useWithdrawDispute = () =>
  useAnswer("Couldn't withdraw the dispute", (id: number) =>
    call(api.chat.splits({ id }).dispute.withdraw.post()),
  );

/** The bill's owner settles someone's dispute. */
export const useResolveDispute = () =>
  useAnswer(
    "Couldn't resolve the dispute",
    ({ id, userId }: { id: number; userId: number }) =>
      call(api.chat.splits({ id }).disputes({ userId }).resolve.post()),
  );

/** Asks what's wrong with a bill, then tells its owner. */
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

/** How this person's new bills are handled. */
export const useSetSplitMode = (personId: number) =>
  useAnswer("Couldn't save", (splitMode: SplitMode) =>
    call(api.people({ id: personId }).patch({ splitMode })),
  );
