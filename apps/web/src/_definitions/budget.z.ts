import { z } from "zod";

import {
  AMOUNT_MAX,
  inputToAmount,
  toOptionalAmount,
  zAmountInput,
} from "./form-fields.z";

export type BudgetFormValues = { categoryId: number | null; amount: string };

export const zBudgetAmount = zAmountInput("Enter a monthly limit");
export const zOverallBudget = z
  .string()
  .refine((v) => inputToAmount(v) <= AMOUNT_MAX, "That amount is too large");

export const isBudgetReady = (v: BudgetFormValues) =>
  v.categoryId !== null && zBudgetAmount.safeParse(v.amount).success;

export const toBudgetPayload = (v: BudgetFormValues) => ({
  categoryId: v.categoryId as number,
  amount: inputToAmount(v.amount),
});

export const toOverallBudgetPayload = (amount: string) => ({
  monthlyBudget: toOptionalAmount(amount),
});
