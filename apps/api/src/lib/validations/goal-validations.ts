import { t } from "elysia";

import { tColor, tDate, tIcon, tId, tNote } from "./_common";

export const CreateGoalSchema = t.Object({
  name: t.String({ minLength: 1, maxLength: 60 }),
  target: t.Integer({ exclusiveMinimum: 0 }),
  targetDate: t.Optional(t.Nullable(tDate)),
  color: tColor,
  icon: tIcon,
});
export const UpdateGoalSchema = t.Partial(CreateGoalSchema);
/** Positive adds money, negative records a withdrawal. */
export const AddContributionSchema = t.Object({
  amount: t.Integer(),
  date: t.Optional(tDate),
  note: tNote(200),
});
export const ContributionParams = t.Object({ id: tId, cid: tId });

export type CreateGoal = typeof CreateGoalSchema.static;
export type UpdateGoal = typeof UpdateGoalSchema.static;
export type AddContribution = typeof AddContributionSchema.static;
