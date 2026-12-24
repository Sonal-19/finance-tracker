import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import type { SplitMode } from "@/hooks/use-split-answers";
import { api, call, callMsg } from "@/lib/api";
import { onError, savedToast } from "@/lib/mutation-feedback";
import {
  queueAddSettlement,
  queueDeleteSettlement,
  queueDeleteSplit,
  queueSaveSplit,
} from "@/lib/offline/queue";
import { invalidate, qk } from "@/lib/query-keys";
import type { Relation, SplitMethod } from "@/lib/split";

/* ---------- queries ---------- */

export const usePeople = () =>
  useQuery({ queryKey: qk.people.all, queryFn: () => call(api.people.get()) });
export type Person = NonNullable<ReturnType<typeof usePeople>["data"]>[number];

export const usePerson = (id: number) =>
  useQuery({
    queryKey: qk.people.detail(id),
    queryFn: () => call(api.people({ id }).get()),
  });
export type PersonDetail = NonNullable<ReturnType<typeof usePerson>["data"]>;

export const useSplitGroups = () =>
  useQuery({
    queryKey: qk.splitGroups.all,
    queryFn: () => call(api["split-groups"].get()),
  });
export type SplitGroup = NonNullable<
  ReturnType<typeof useSplitGroups>["data"]
>[number];

export const useSplitGroup = (id: number) =>
  useQuery({
    queryKey: qk.splitGroups.detail(id),
    queryFn: () => call(api["split-groups"]({ id }).get()),
  });

export const useSplits = () =>
  useQuery({
    queryKey: qk.splits.list,
    queryFn: () => call(api.splits.get({ query: { limit: 100 } })),
  });
export type Split = NonNullable<ReturnType<typeof useSplits>["data"]>[number];

export function useSplit(id: number | null) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: qk.splits.detail(id),
    queryFn: () => call(api.splits({ id: id! }).get()),
    // A split made offline (negative id) exists only in the cached list.
    enabled: !!id && id > 0,
    initialData: () =>
      qc.getQueryData<Split[]>(qk.splits.list)?.find((s) => s.id === id),
    initialDataUpdatedAt: 0,
  });
}

export const useSplitSummary = () =>
  useQuery({
    queryKey: qk.splits.summary,
    queryFn: () => call(api.splits.summary.get()),
  });

/* ---------- mutations ---------- */

/** Splits touch balances, the user's share transaction (and so account and
 * event totals), reports and budgets. */
function useInvalidateSplits() {
  const qc = useQueryClient();
  return () =>
    invalidate(qc, [
      qk.people.all,
      qk.splitGroups.all,
      qk.splits.all,
      qk.transactions.all,
      qk.reports.all,
      qk.budgets.all,
      qk.categories.all,
      qk.accounts.all,
      qk.events.all,
    ]);
}

export type PersonInput = {
  name: string;
  phone?: string | null;
  email?: string | null;
  relation: Relation;
  /** Editing someone on the app only. */
  splitMode?: SplitMode;
};

export function useSavePerson() {
  const invalidate = useInvalidateSplits();
  return useMutation({
    mutationFn: async ({ id, ...body }: PersonInput & { id?: number }) => {
      if (id) return callMsg(api.people({ id }).patch(body));
      return callMsg(api.people.post(body));
    },
    onSuccess: ({ message }) => {
      toast.success(message);
      invalidate();
    },
    onError,
  });
}

export function useDeletePerson() {
  const invalidate = useInvalidateSplits();
  return useMutation({
    mutationFn: (id: number) => callMsg(api.people({ id }).delete()),
    onSuccess: ({ message }) => {
      toast.success(message);
      invalidate();
    },
    onError,
  });
}

export type GroupInput = {
  name: string;
  icon: string;
  color: string;
  memberIds: number[];
};

export function useSaveGroup() {
  const invalidate = useInvalidateSplits();
  return useMutation({
    mutationFn: async ({ id, ...body }: GroupInput & { id?: number }) => {
      if (id) return callMsg(api["split-groups"]({ id }).patch(body));
      return callMsg(api["split-groups"].post(body));
    },
    onSuccess: ({ message }) => {
      toast.success(message);
      invalidate();
    },
    onError,
  });
}

export function useDeleteGroup() {
  const invalidate = useInvalidateSplits();
  return useMutation({
    mutationFn: (id: number) => callMsg(api["split-groups"]({ id }).delete()),
    onSuccess: ({ message }) => {
      toast.success(message);
      invalidate();
    },
    onError,
  });
}

export type SplitInput = {
  description: string;
  total: number;
  date: string;
  groupId: number | null;
  paidByPersonId: number | null;
  method: SplitMethod;
  participants: { personId: number | null; value?: number }[];
  categoryId: number | null;
  ownShare: "recorded" | "skipped";
  accountId?: number | null;
  eventId?: number | null;
  bookId?: number | null;
  note?: string | null;
  fromTransactionId?: number;
};

/** Saved on this device first, synced in the background (works offline). */
export function useSaveSplit() {
  return useMutation({
    mutationFn: async (input: SplitInput & { id?: number }) => ({
      data: queueSaveSplit(input),
      message: input.id ? "Split updated" : "Expense split",
    }),
    onSuccess: ({ message }) => savedToast(message),
    onError,
  });
}

export function useDeleteSplit() {
  return useMutation({
    mutationFn: async (id: number) => queueDeleteSplit(id),
    onSuccess: () => savedToast("Split deleted"),
    onError,
  });
}

export type SettlementInput = {
  personId: number;
  groupId?: number | null;
  direction: "received" | "paid";
  amount: number;
  date?: string;
  note?: string | null;
};

export function useAddSettlement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      files,
      ...body
    }: SettlementInput & { files?: File[] }) => {
      const person = qc
        .getQueryData<Person[]>(qk.people.all)
        ?.find((p) => p.id === body.personId);
      const name = person?.name;
      queueAddSettlement(body, name, files);
      // The one who was paid is on the app: it counts once they confirm it.
      if (body.direction === "paid" && person?.linkedUserId)
        return `Sent to ${name} to confirm`;
      return name ? `Payment with ${name} recorded` : "Payment recorded";
    },
    onSuccess: (message) => savedToast(message),
    onError,
  });
}

export function useDeleteSettlement() {
  return useMutation({
    mutationFn: async (id: number) => queueDeleteSettlement(id),
    onSuccess: () => savedToast("Payment removed"),
    onError,
  });
}

/** Tag a platform user by exact @username (creates the linked person). */
export function useLinkPerson() {
  const invalidate = useInvalidateSplits();
  return useMutation({
    mutationFn: (body: { username: string; splitMode?: SplitMode }) =>
      callMsg(api.people.link.post(body)),
    onSuccess: ({ message }) => {
      toast.success(message);
      invalidate();
    },
    onError,
  });
}

/** Tag someone already in your people by @username; their past splits are
 * shared with them too. */
export function useTagPerson() {
  const invalidate = useInvalidateSplits();
  return useMutation({
    mutationFn: ({ id, username }: { id: number; username: string }) =>
      callMsg(api.people({ id }).link.post({ username })),
    onSuccess: ({ message }) => {
      toast.success(message);
      invalidate();
    },
    onError,
  });
}

export function useUntagPerson() {
  const invalidate = useInvalidateSplits();
  return useMutation({
    mutationFn: (id: number) => callMsg(api.people({ id }).link.delete()),
    onSuccess: ({ message }) => {
      toast.success(message);
      invalidate();
    },
    onError,
  });
}

export const useSharedSplits = () =>
  useQuery({
    queryKey: qk.splits.shared,
    queryFn: () => call(api.splits.shared.get()),
  });
export type SharedSplit = NonNullable<
  ReturnType<typeof useSharedSplits>["data"]
>[number];

export function useSetSharedAdded() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: number;
      decision: SharedSplit["decision"];
      /** My expense category for the copy; omitted = keep / match. */
      categoryId?: number;
      /** `always` also files their future splits from that category there. */
      remember?: "split" | "always";
    }) => callMsg(api.splits.shared({ id }).decision.put(body)),
    onSuccess: ({ message }) => {
      toast.success(message);
      qc.invalidateQueries({ queryKey: qk.splits.shared });
      qc.invalidateQueries({ queryKey: qk.transactions.all });
      qc.invalidateQueries({ queryKey: qk.reports.all });
      qc.invalidateQueries({ queryKey: qk.accounts.all });
      qc.invalidateQueries({ queryKey: qk.budgets.all });
    },
    onError,
  });
}
