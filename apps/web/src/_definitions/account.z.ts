import { z } from "zod";

import type { AccountInput, TransferInput } from "@/hooks/use-accounts";

import {
  AMOUNT_MAX,
  inputToAmount,
  toNote,
  zAmountInput,
  zDateInput,
  zNoteInput,
} from "./form-fields.z";

// Mirrors apps/api/src/lib/validations/account-validations.ts.

export type AccountFormValues = Omit<AccountInput, "openingBalance"> & {
  /** Rupees as typed; "" = 0. */
  opening: string;
};

export const zAccountName = z
  .string()
  .trim()
  .min(1, "Enter a name")
  .max(40, "At most 40 characters");
/** Same limits as the API's `openingBalance` (± ₹1,000 crore). */
export const zOpeningBalance = z
  .string()
  .refine(
    (v) => v === "" || v === "-" || Math.abs(inputToAmount(v)) <= AMOUNT_MAX,
    "That amount is too large",
  );

/** Today's request body. Card dues are money you owe: they're stored as a
 * negative balance whatever sign was typed. */
export function toAccountPayload(v: AccountFormValues): AccountInput {
  const opening = inputToAmount(v.opening || "0");
  return {
    name: v.name,
    type: v.type,
    icon: v.icon,
    color: v.color,
    openingBalance: v.type === "credit_card" ? -Math.abs(opening) : opening,
  };
}

export type TransferFormValues = {
  fromAccountId: number | null;
  toAccountId: number | null;
  amount: string;
  date: string;
  note: string;
};

export const zTransferAmount = zAmountInput("Enter an amount");
export const zTransferDate = zDateInput;
export const zTransferNote = zNoteInput(200);

export const isTransferReady = (v: TransferFormValues) =>
  !!v.fromAccountId &&
  !!v.toAccountId &&
  v.fromAccountId !== v.toAccountId &&
  zTransferAmount.safeParse(v.amount).success &&
  zTransferDate.safeParse(v.date).success;

/** Today's request body (call once `isTransferReady`). */
export const toTransferPayload = (v: TransferFormValues): TransferInput => ({
  fromAccountId: v.fromAccountId as number,
  toAccountId: v.toAccountId as number,
  amount: inputToAmount(v.amount),
  date: v.date,
  note: toNote(v.note),
});
