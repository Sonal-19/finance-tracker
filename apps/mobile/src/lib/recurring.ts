import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert } from "react-native";

import { api, call } from "./api";
import { formatDay } from "./format";
import { haptic } from "./haptics";

/**
 * Recurring rules (same endpoints and query key as the web's
 * `use-recurring.ts`): the server posts each one on its date and reminds
 * before it. Shared rules: the owner shares with tagged people for a
 * per-person amount; they accept (their own copy follows the owner) or
 * decline. Needs an account and a connection.
 */

const fetchRules = () => call(api.recurring.get());
export type Rule = Awaited<ReturnType<typeof fetchRules>>[number];
const fetchInvites = () => call(api.recurring.shared.get());
export type Invite = Awaited<ReturnType<typeof fetchInvites>>[number];

export type Frequency = "daily" | "weekly" | "monthly" | "yearly";
export const FREQUENCIES: { value: Frequency; label: string; every: string }[] =
  [
    { value: "daily", label: "Daily", every: "Every day" },
    { value: "weekly", label: "Weekly", every: "Every week" },
    { value: "monthly", label: "Monthly", every: "Every month" },
    { value: "yearly", label: "Yearly", every: "Every year" },
  ];
export const frequencyLabel = (f: Frequency) =>
  FREQUENCIES.find((x) => x.value === f)?.label ?? f;

/** What one rule comes to in an average month. */
export const perMonth = (amount: number, f: Frequency) =>
  f === "daily"
    ? (amount * 365) / 12
    : f === "weekly"
      ? (amount * 52) / 12
      : f === "yearly"
        ? amount / 12
        : amount;

/** "Today", "Tomorrow", "in 5 days", else the date. */
export function nextLabel(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  const due = new Date(y ?? 2000, (m ?? 1) - 1, d ?? 1);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((due.getTime() - today.getTime()) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days > 1 && days < 7) return `in ${days} days`;
  return formatDay(ymd);
}

export const useRecurring = (enabled = true) =>
  useQuery({ queryKey: ["recurring"], queryFn: fetchRules, enabled });
export const useRecurringInvites = (enabled = true) =>
  useQuery({
    queryKey: ["recurring", "shared"],
    queryFn: fetchInvites,
    enabled,
  });

export type RuleInput = {
  type: "debit" | "credit";
  amount: number;
  categoryId: number;
  accountId?: number;
  bookId?: number;
  note?: string | null;
  frequency: Frequency;
  startDate: string;
  endDate?: string | null;
  reminder?: "default" | "custom" | "off";
  reminderDaysBefore?: number | null;
  reminderTime?: string | null;
  reminderCadence?: "daily" | "once" | null;
};

const failed = (title: string) => (e: Error) => {
  haptic("error");
  Alert.alert(title, e.message);
};

function useRefresh() {
  const qc = useQueryClient();
  // Running a rule can post entries, so the money screens refresh too.
  return () =>
    Promise.all(
      ["recurring", "transactions", "reports", "budgets", "accounts"].map((k) =>
        qc.invalidateQueries({ queryKey: [k] }),
      ),
    );
}

export function useSaveRule() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, ...body }: Partial<RuleInput> & { id?: number }) =>
      id
        ? call(api.recurring({ id }).patch(body))
        : call(api.recurring.post(body as RuleInput)),
    onSuccess: () => {
      haptic("success");
      void refresh();
    },
    onError: failed("Couldn't save"),
  });
}

export function useRuleStatus() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: "active" | "paused" }) =>
      call(api.recurring({ id }).patch({ status })),
    onSuccess: () => {
      haptic("success");
      void refresh();
    },
    onError: failed("Couldn't change it"),
  });
}

/** Asks first; entries it already made are kept. */
export function useDeleteRule() {
  const refresh = useRefresh();
  const m = useMutation({
    mutationFn: (id: number) => call(api.recurring({ id }).delete()),
    onSuccess: () => {
      haptic("success");
      void refresh();
    },
    onError: failed("Couldn't delete"),
  });
  return (rule: Rule, after?: () => void) => {
    haptic("warning");
    Alert.alert(
      "Delete this recurring entry?",
      rule.shares.length
        ? "Entries it already made are kept. The people you shared it with have theirs paused."
        : "Entries it already made are kept.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => m.mutate(rule.id, { onSuccess: () => after?.() }),
        },
      ],
    );
  };
}

export function useSetRuleShares() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({
      id,
      shares,
    }: {
      id: number;
      shares: { personId: number; amount: number; reinvite?: boolean }[];
    }) => call(api.recurring({ id }).shares.put({ shares })),
    onSuccess: () => {
      haptic("success");
      void refresh();
    },
    onError: failed("Couldn't share it"),
  });
}

export function useAnswerInvite() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({
      id,
      answer,
      categoryId,
    }: {
      id: number;
      answer: "accept" | "decline";
      categoryId?: number;
    }) =>
      answer === "accept"
        ? call(
            api.recurring
              .shared({ id })
              .accept.post(categoryId ? { categoryId } : {}),
          )
        : call(api.recurring.shared({ id }).decline.post()),
    onSuccess: () => {
      haptic("success");
      void refresh();
    },
    onError: failed("Couldn't answer"),
  });
}
