import type { GoalInput } from "@/hooks/use-finance";
import {
  inputToAmount,
  zAmountInput,
  zDateInput,
  zNameInput,
  zOptionalDateInput,
} from "./form-fields.z";

// Mirrors apps/api/src/lib/validations/goal-validations.ts.

export type GoalFormValues = {
  name: string;
  target: string;
  /** "" = no target date. */
  targetDate: string;
  color: string;
  icon: string;
};

export const zGoalName = zNameInput(60);
export const zGoalTarget = zAmountInput("Enter a target");
export const zGoalDate = zOptionalDateInput;

export const isGoalReady = (v: GoalFormValues) =>
  zGoalName.safeParse(v.name).success &&
  zGoalTarget.safeParse(v.target).success &&
  zGoalDate.safeParse(v.targetDate).success;

/** Today's request body (the name is sent as typed). */
export const toGoalPayload = (v: GoalFormValues): GoalInput => ({
  name: v.name,
  target: inputToAmount(v.target),
  targetDate: v.targetDate || null,
  color: v.color,
  icon: v.icon,
});

export type ContributionFormValues = {
  mode: "add" | "withdraw";
  amount: string;
  date: string;
};

export const zContributionAmount = zAmountInput("Enter an amount");
export const zContributionDate = zDateInput;

export const isContributionReady = (v: ContributionFormValues) =>
  zContributionAmount.safeParse(v.amount).success &&
  zContributionDate.safeParse(v.date).success;

/** Positive adds money, negative records a withdrawal. */
export const toContributionPayload = (v: ContributionFormValues) => ({
  amount: (v.mode === "add" ? 1 : -1) * inputToAmount(v.amount),
  date: v.date,
});
