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
import { localApi, localReady, localWrite } from "./local";
import type { useAccounts, useCategories } from "./queries";
import { isGuest } from "./session";
import type { SocialProof } from "./social";

/** On the device in account-free mode, else the API (see `queries.ts`). */
async function either<T>(remote: () => Promise<T>, local: () => unknown) {
  if (!isGuest()) return remote();
  await localReady();
  return local() as T;
}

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
    queryFn: () => either(() => call(api.books.get()), localApi.books),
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
    either(
      () =>
        id
          ? call(api.accounts({ id }).patch(body))
          : call(api.accounts.post(body)),
      () => localWrite.saveAccount({ id, ...body }),
    ),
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
      either(
        () =>
          action === "default"
            ? call(api.accounts({ id }).default.post())
            : action === "delete"
              ? call(api.accounts({ id }).delete())
              : call(
                  api.accounts({ id }).patch({
                    status: action === "archive" ? "archived" : "active",
                  }),
                ),
        () => localWrite.accountAction(id, action),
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
    either(
      () =>
        id
          ? call(api.categories({ id }).patch(rest))
          : call(api.categories.post({ type, ...rest })),
      () => localWrite.saveCategory({ id, type, ...rest }),
    ),
  );

export const useDeleteCategory = () =>
  useAction(
    ({ id, reassignTo }: { id: number; reassignTo?: number }) =>
      either(
        () =>
          call(
            api.categories({ id }).delete(undefined, {
              query: reassignTo ? { reassignTo } : {},
            }),
          ),
        () => localWrite.deleteCategory(id, reassignTo),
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
    either(
      () =>
        id ? call(api.books({ id }).patch(body)) : call(api.books.post(body)),
      () => localWrite.saveBook({ id, ...body }),
    ),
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
      either(
        () =>
          action === "default"
            ? call(api.books({ id }).default.post())
            : action === "delete"
              ? call(api.books({ id }).delete())
              : call(
                  api.books({ id }).patch({
                    status: action === "archive" ? "archived" : "active",
                  }),
                ),
        () => localWrite.bookAction(id, action),
      ),
    "Couldn't change it",
  );

// ── Budgets ─────────────────────────────────────────────────────────────

export const useSaveBudget = () =>
  useAction(({ categoryId, amount }: { categoryId: number; amount: number }) =>
    either(
      () => call(api.budgets.put({ categoryId, amount })),
      () => localWrite.saveBudget(categoryId, amount),
    ),
  );

export const useDeleteBudget = () =>
  useAction(
    (id: number) =>
      either(
        () => call(api.budgets({ id }).delete()),
        () => localWrite.deleteBudget(id),
      ),
    "Couldn't remove",
  );

/** The monthly budget for everything (null removes it). */
export const useSaveOverallBudget = () =>
  useAction((monthlyBudget: number | null) =>
    either(
      () => call(api.profile.patch({ monthlyBudget })),
      () => localWrite.saveOverallBudget(monthlyBudget),
    ),
  );

// ── Account ─────────────────────────────────────────────────────────────

/** Deletes the user and everything they own (App Store rule 5.1.1(v)). */
export const useDeleteMyAccount = () =>
  useMutation({
    mutationFn: (proof: { password: string } | { social: SocialProof }) =>
      call(api.profile.delete(proof)),
    onError: (e) => {
      haptic("error");
      Alert.alert("Couldn't delete your account", e.message);
    },
  });
