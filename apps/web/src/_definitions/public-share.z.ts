import { z } from "zod";

import {
  inputToAmount,
  toNote,
  zAmountInput,
  zNoteInput,
} from "./form-fields.z";

// Mirrors the public parts of apps/api/src/lib/validations/
// share-validations.ts (UnlockSchema, PaymentClaimSchema) and
// person-share-validations.ts (SettlementClaimSchema).

export const zUnlockPassword = z
  .string()
  .min(1, "Enter the password")
  .max(64, "At most 64 characters");

export const zClaimAmount = zAmountInput("Enter the amount you paid");
export const zClaimReference = zNoteInput(40);
export const zPayerName = zNoteInput(60);
export const zClaimNote = zNoteInput(120);

/** "I've paid" on a book link. */
export type PaymentClaimValues = {
  amount: string;
  payerName: string;
  reference: string;
};

/** "I've paid you back" on a person link. */
export type SettlementClaimValues = {
  amount: string;
  reference: string;
  note: string;
};

/** Paid at least something, as the old disabled rule. */
export const isClaimReady = (v: { amount: string }) =>
  zClaimAmount.safeParse(v.amount).success;

/** Today's request body for `POST /public/shares/:token/claims`. */
export const toPaymentClaimPayload = (v: PaymentClaimValues) => ({
  amount: inputToAmount(v.amount),
  payerName: toNote(v.payerName),
  reference: toNote(v.reference),
});

/** Today's request body for `POST /public/person-shares/:token/claims`. */
export const toSettlementClaimPayload = (v: SettlementClaimValues) => ({
  amount: inputToAmount(v.amount),
  reference: toNote(v.reference),
  note: toNote(v.note),
});
