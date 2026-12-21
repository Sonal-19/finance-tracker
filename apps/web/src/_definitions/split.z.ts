import { z } from "zod";

import type { SplitInput, useSplit } from "@/hooks/use-splits";
import { fromAmount, todayStr, ymd } from "@/lib/format";
import { previewShares, type SplitMethod } from "@/lib/split";

import {
  inputToAmount,
  toNote,
  zAmountInput,
  zDateInput,
  zNoteInput,
} from "./form-fields.z";

// Mirrors apps/api/src/lib/validations/split-validations.ts.

/** Participant key: "me" for the user, otherwise the person id. */
export type SplitKey = "me" | `${number}`;
export const keyOf = (personId: number | null): SplitKey =>
  personId === null ? "me" : `${personId}`;
export const idOf = (k: SplitKey) => (k === "me" ? null : Number(k));

/** The split sheet's values. Also the shape kept in the draft store
 * (`split:new`, `split:<id>`), so renaming a key drops saved drafts. */
export type SplitFormValues = {
  description: string;
  total: string;
  date: string;
  groupId: number | null;
  paidBy: SplitKey;
  method: SplitMethod;
  selected: SplitKey[];
  /** What was typed per participant (amount, % or shares). */
  values: Record<string, string>;
  categoryId: number | null;
  recordExpense: boolean;
  accountId: number | null;
  eventId: number | null;
  bookId: number | null;
  note: string;
};

export const zSplitDescription = z
  .string()
  .trim()
  .min(1, "Add a description")
  .max(120, "At most 120 characters");
export const zSplitTotal = zAmountInput("Enter the total amount");
export const zSplitDate = zDateInput;
export const zSplitNote = zNoteInput(500);

export const blankSplit = (): SplitFormValues => ({
  description: "",
  total: "",
  date: todayStr(),
  groupId: null,
  paidBy: "me",
  method: "equal",
  selected: ["me"],
  values: {},
  categoryId: null,
  recordExpense: true,
  accountId: null,
  eventId: null,
  bookId: null,
  note: "",
});

type SplitDetail = NonNullable<ReturnType<typeof useSplit>["data"]>;

/** The values for editing a saved split. */
export function splitValuesOf(s: SplitDetail): SplitFormValues {
  return {
    description: s.description,
    total: String(fromAmount(s.total)),
    date: ymd(s.date),
    groupId: s.group?.id ?? null,
    paidBy: keyOf(s.paidBy?.id ?? null),
    method: s.method,
    selected: s.shares.map((x) => keyOf(x.personId)),
    values: Object.fromEntries(
      s.shares.map((x) => [
        keyOf(x.personId),
        x.value === null
          ? ""
          : String(s.method === "exact" ? fromAmount(x.amount) : x.value),
      ]),
    ),
    categoryId: s.category?.id ?? null,
    recordExpense: s.ownShare === "recorded",
    accountId: s.accountId,
    eventId: s.eventId,
    bookId: s.bookId,
    note: s.note ?? "",
  };
}

/** What was typed for a participant, in the unit the API expects. */
export const typedValue = (v: SplitFormValues, k: SplitKey) =>
  v.method === "exact"
    ? inputToAmount(v.values[k] ?? "")
    : Number(v.values[k] ?? 0);

/** Each participant's share (paise) and why it doesn't add up, if it doesn't. */
export const splitPreview = (v: SplitFormValues) =>
  previewShares(
    inputToAmount(v.total),
    v.method,
    v.selected.map((k) => ({ key: k, value: typedValue(v, k) })),
  );

/** Why it can't be saved yet (shown on the submit button), or null. */
export function splitProblem(
  v: SplitFormValues,
  preview = splitPreview(v),
): string | null {
  const meIn = v.selected.includes("me");
  const othersIn = v.selected.some((k) => k !== "me");
  const description = zSplitDescription.safeParse(v.description);
  if (!description.success) return description.error.issues[0]?.message ?? "";
  const total = zSplitTotal.safeParse(v.total);
  if (!total.success) return total.error.issues[0]?.message ?? "";
  if (v.paidBy === "me" && !othersIn)
    return "Pick at least one person to split with";
  if (v.paidBy !== "me" && !meIn)
    return "Include yourself when someone else paid";
  if (preview.error) return preview.error;
  if (meIn && v.recordExpense && !v.categoryId)
    return "Pick a category for your share";
  if (!zSplitDate.safeParse(v.date).success) return "Pick a date";
  return null;
}

/** Today's request body. */
export function toSplitPayload(
  v: SplitFormValues,
  fromTransactionId?: number,
): SplitInput {
  return {
    description: v.description.trim(),
    total: inputToAmount(v.total),
    date: v.date,
    groupId: v.groupId,
    paidByPersonId: idOf(v.paidBy),
    method: v.method,
    participants: v.selected.map((k) => ({
      personId: idOf(k),
      ...(v.method !== "equal" && { value: typedValue(v, k) }),
    })),
    categoryId: v.categoryId,
    ownShare: v.recordExpense ? "recorded" : "skipped",
    accountId: v.accountId,
    eventId: v.eventId,
    bookId: v.bookId,
    note: toNote(v.note),
    fromTransactionId,
  };
}
