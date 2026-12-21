import { z } from "zod";

import {
  AMOUNT_MAX,
  inputToAmount,
  toOptionalAmount,
  zAmountInput,
} from "./form-fields.z";

// Mirrors apps/api/src/lib/validations/budget-validations.ts and the
// profile's `monthlyBudget`.

export type BudgetFormValues = { categoryId: number | null; amount: string };

export const zBudgetAmount = zAmountInput("Enter a monthly limit");
/** Empty removes it; 0 is allowed, as the API's `monthlyBudget`. */
export const zOverallBudget = z
  .string()
  .refine((v) => inputToAmount(v) <= AMOUNT_MAX, "That amount is too large");

export const isBudgetReady = (v: BudgetFormValues) =>
  v.categoryId !== null && zBudgetAmount.safeParse(v.amount).success;

/** Today's request body (call once `isBudgetReady`). */
export const toBudgetPayload = (v: BudgetFormValues) => ({
  categoryId: v.categoryId as number,
  amount: inputToAmount(v.amount),
});

/** Empty removes the overall budget. */
export const toOverallBudgetPayload = (amount: string) => ({
  monthlyBudget: toOptionalAmount(amount),
});
