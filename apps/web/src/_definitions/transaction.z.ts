import { z } from "zod";

import type {
  Currency,
  Txn,
  TxnInput,
  TxnType,
} from "@/hooks/use-transactions";
import { fromAmount, ymd } from "@/lib/format";

import {
  inputToAmount,
  toNote,
  zAmountInput,
  zDateInput,
  zNoteInput,
} from "./form-fields.z";

// Mirrors apps/api/src/lib/validations/transaction-validations.ts.

/** The transaction sheet's values. Also the shape kept in the draft store
 * (`txn:new`, `txn:<id>`), so renaming a key drops saved drafts. */
export type TxnFormValues = {
  type: TxnType;
  amount: string;
  categoryId: number | null;
  date: string;
  note: string;
  currency: Currency;
  /** Manual USD→INR rate; "" = use the day's market rate. */
  fxRate: string;
  /** null = the default payment method / book (applied on submit). */
  accountId: number | null;
  bookId: number | null;
  eventId: number | null;
};

export const zTxnAmount = zAmountInput("Enter an amount");
export const zTxnDate = zDateInput;
export const zTxnNote = zNoteInput(500);
/** Same limits as the API's `fxRate`; "" = market rate. */
export const zFxRate = z
  .string()
  .refine(
    (v) => v === "" || (Number(v) > 0 && Number(v) <= 100_000),
    "Enter a rate above 0",
  );

/** Has the user typed anything worth keeping? */
export const isTxnDirty = (v: TxnFormValues) =>
  v.amount !== "" || v.note.trim() !== "";

/** The values for editing a saved row. */
export function txnValuesOf(editing: Txn): TxnFormValues {
  return {
    type: editing.type,
    categoryId: editing.category.id,
    date: ymd(editing.date),
    note: editing.note ?? "",
    accountId: editing.account.id,
    bookId: editing.book.id,
    eventId: editing.event?.id ?? null,
    // Foreign entries reopen in their currency with the rate they were saved at.
    ...(editing.originalCurrency === "USD" && editing.originalAmount !== null
      ? {
          currency: "USD" as const,
          amount: String(fromAmount(editing.originalAmount)),
          fxRate: editing.fxRate ? String(editing.fxRate) : "",
        }
      : {
          currency: "INR" as const,
          amount: String(fromAmount(editing.amount)),
          fxRate: "",
        }),
  };
}

/** The rate a foreign entry is saved at: the user's, else the market's. */
export function txnRate(v: TxnFormValues, marketRate?: number) {
  if (v.currency === "INR") return 1;
  const manual = Number(v.fxRate);
  return manual > 0 ? manual : marketRate;
}

/** Can it be saved? (The submit button stays disabled until then.) */
export const isTxnReady = (v: TxnFormValues, marketRate?: number) =>
  zTxnAmount.safeParse(v.amount).success &&
  v.categoryId !== null &&
  zTxnDate.safeParse(v.date).success &&
  zFxRate.safeParse(v.fxRate).success &&
  !!txnRate(v, marketRate);

/** Today's request body. Empty account / book fall back to the given
 * defaults; still empty, they're left out and the API uses its own. */
export function toTxnPayload(
  v: TxnFormValues & { categoryId: number },
  defaults: { accountId?: number | null; bookId?: number | null },
): TxnInput {
  const manualRate = Number(v.fxRate);
  const accountId = v.accountId ?? defaults.accountId;
  const bookId = v.bookId ?? defaults.bookId;
  return {
    type: v.type,
    amount: inputToAmount(v.amount),
    currency: v.currency,
    ...(v.currency !== "INR" && manualRate > 0 && { fxRate: manualRate }),
    categoryId: v.categoryId,
    date: v.date,
    ...(accountId && { accountId }),
    ...(bookId && { bookId }),
    eventId: v.eventId,
    note: toNote(v.note),
  };
}
