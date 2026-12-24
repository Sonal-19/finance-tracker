import { z } from "zod";

import {
  inputToAmount,
  toNote,
  zAmountInput,
  zNoteInput,
} from "./form-fields.z";

export const zUnlockPassword = z
  .string()
  .min(1, "Enter the password")
  .max(64, "At most 64 characters");

export const zClaimAmount = zAmountInput("Enter the amount you paid");
export const zClaimReference = zNoteInput(40);
export const zPayerName = zNoteInput(60);
export const zClaimNote = zNoteInput(120);

export type PaymentClaimValues = {
  amount: string;
  payerName: string;
  reference: string;
};

export type SettlementClaimValues = {
  amount: string;
  reference: string;
  note: string;
};

export const isClaimReady = (v: { amount: string }) =>
  zClaimAmount.safeParse(v.amount).success;

export const toPaymentClaimPayload = (v: PaymentClaimValues) => ({
  amount: inputToAmount(v.amount),
  payerName: toNote(v.payerName),
  reference: toNote(v.reference),
});

export const toSettlementClaimPayload = (v: SettlementClaimValues) => ({
  amount: inputToAmount(v.amount),
  reference: toNote(v.reference),
  note: toNote(v.note),
});
