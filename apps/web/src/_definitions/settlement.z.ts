import type { SettlementInput } from "@/hooks/use-splits";

import {
  inputToAmount,
  toNote,
  zAmountInput,
  zDateInput,
  zNoteInput,
} from "./form-fields.z";

// Mirrors apps/api/src/lib/validations/settlement-validations.ts.

export type SettleFormValues = {
  direction: SettlementInput["direction"];
  amount: string;
  date: string;
  note: string;
};

export const zSettleAmount = zAmountInput("Enter an amount");
export const zSettleDate = zDateInput;
export const zSettleNote = zNoteInput(200);

export const isSettleReady = (v: SettleFormValues) =>
  zSettleAmount.safeParse(v.amount).success &&
  zSettleDate.safeParse(v.date).success;

/** Today's request body. */
export const toSettlementPayload = (
  v: SettleFormValues,
  target: { personId: number; groupId?: number | null },
): SettlementInput => ({
  personId: target.personId,
  groupId: target.groupId ?? null,
  direction: v.direction,
  amount: inputToAmount(v.amount),
  date: v.date,
  note: toNote(v.note),
});
