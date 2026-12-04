import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Alert } from "react-native";
import { api, call } from "./api";
import { haptic } from "./haptics";
import type { AccountType } from "./icons";
import type { useAccounts, useCategories } from "./queries";

/**
 * Payment methods, categories, books and budgets: the settings-like lists.
 * These need a connection (same as the web; only daily entries are queued
 * offline), so mutations just refetch on success.
 */

export type Account = NonNullable<
  ReturnType<typeof useAccounts>["data"]
>["accounts"][number];
export type Category = NonNullable<
  ReturnType<typeof useCategories>["data"]
>[number];

export const useBooks = () =>
  useQuery({
    queryKey: ["books"],
    queryFn: () => call(api.books.get()),
    staleTime: 5 * 60_000,
  });
export type Book = NonNullable<ReturnType<typeof useBooks>["data"]>[number];

/** Everything that shows a total or a name of these. */
const refetchAll = (qc: QueryClient) =>
  Promise.all(
    [
      "accounts",
      "categories",
      "books",
      "budgets",
      "transactions",
      "reports",
      "me",
    ].map((key) => qc.invalidateQueries({ queryKey: [key] })),
  );

/** A mutation that buzzes, refetches, and explains a refusal in an alert. */
function useAction<V>(fn: (v: V) => Promise<unknown>, title = "Couldn't save") {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      haptic("success");
      return refetchAll(qc);
    },
    onError: (e) => {
      haptic("error");
      Alert.alert(title, e.message);
    },
  });
}

// ── Payment methods ─────────────────────────────────────────────────────

export type AccountInput = {
  name: string;
  type: AccountType;
  icon: string;
  color: string;
  openingBalance: number;
};

export const useSaveAccount = () =>
  useAction(({ id, ...body }: AccountInput & { id?: number }) =>
    id ? call(api.accounts({ id }).patch(body)) : call(api.accounts.post(body)),
  );

export const useAccountAction = () =>
  useAction(
    ({
      id,
      action,
    }: {
      id: number;
      action: "archive" | "restore" | "default" | "delete";
    }) =>
      action === "default"
        ? call(api.accounts({ id }).default.post())
        : action === "delete"
          ? call(api.accounts({ id }).delete())
          : call(
              api.accounts({ id }).patch({
                status: action === "archive" ? "archived" : "active",
              }),
            ),
    "Couldn't change it",
  );

// ── Categories ──────────────────────────────────────────────────────────

export type CategoryInput = {
  name: string;
  type: "credit" | "debit";
  icon: string;
  color: string;
};

export const useSaveCategory = () =>
  useAction(({ id, type, ...rest }: CategoryInput & { id?: number }) =>
    id
      ? call(api.categories({ id }).patch(rest))
      : call(api.categories.post({ type, ...rest })),
  );

export const useDeleteCategory = () =>
  useAction(
    ({ id, reassignTo }: { id: number; reassignTo?: number }) =>
      call(
        api.categories({ id }).delete(undefined, {
          query: reassignTo ? { reassignTo } : {},
        }),
      ),
    "Couldn't delete",
  );

// ── Books ───────────────────────────────────────────────────────────────

export type BookInput = {
  name: string;
  icon: string;
  color: string;
  note?: string | null;
  totals: "included" | "separate";
};

export const useSaveBook = () =>
  useAction(({ id, ...body }: BookInput & { id?: number }) =>
    id ? call(api.books({ id }).patch(body)) : call(api.books.post(body)),
  );

export const useBookAction = () =>
  useAction(
    ({
      id,
      action,
    }: {
      id: number;
      action: "archive" | "restore" | "default" | "delete";
    }) =>
      action === "default"
        ? call(api.books({ id }).default.post())
        : action === "delete"
          ? call(api.books({ id }).delete())
          : call(
              api.books({ id }).patch({
                status: action === "archive" ? "archived" : "active",
              }),
            ),
    "Couldn't change it",
  );

// ── Budgets ─────────────────────────────────────────────────────────────

export const useSaveBudget = () =>
  useAction(({ categoryId, amount }: { categoryId: number; amount: number }) =>
    call(api.budgets.put({ categoryId, amount })),
  );

export const useDeleteBudget = () =>
  useAction(
    (id: number) => call(api.budgets({ id }).delete()),
    "Couldn't remove",
  );

/** The monthly budget for everything (null removes it). */
export const useSaveOverallBudget = () =>
  useAction((monthlyBudget: number | null) =>
    call(api.profile.patch({ monthlyBudget })),
  );

// ── Account ─────────────────────────────────────────────────────────────

/** Deletes the user and everything they own (App Store rule 5.1.1(v)). */
export const useDeleteMyAccount = () =>
  useMutation({
    mutationFn: (password: string) => call(api.profile.delete({ password })),
    onError: (e) => {
      haptic("error");
      Alert.alert("Couldn't delete your account", e.message);
    },
  });
