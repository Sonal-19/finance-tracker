import {
  frequencies,
  recurringReminderModes,
  reminderCadences,
  txnTypes,
} from "$/db/schema";
import { MAX_DAYS_BEFORE, TIME_PATTERN } from "$/lib/utils/reminders";
import { tEnum } from "$/lib/utils/schema";
import { t } from "elysia";

import { tDate, tNote } from "./_common";

export const CreateRuleSchema = t.Object({
  type: tEnum(txnTypes),
  amount: t.Integer({ exclusiveMinimum: 0 }),
  categoryId: t.Integer({ minimum: 1 }),
  /** Omitted = the user's default account. */
  accountId: t.Optional(t.Integer({ minimum: 1 })),
  /** Omitted = the user's default book. */
  bookId: t.Optional(t.Integer({ minimum: 1 })),
  note: tNote(500),
  frequency: tEnum(frequencies),
  startDate: tDate,
  endDate: t.Optional(t.Nullable(tDate)),
  /** Omitted = `default` (3, 2 and 1 days before at 09:00). */
  reminder: t.Optional(tEnum(recurringReminderModes)),
  /** `custom` only. */
  reminderDaysBefore: t.Optional(
    t.Nullable(t.Integer({ minimum: 0, maximum: MAX_DAYS_BEFORE })),
  ),
  reminderTime: t.Optional(t.Nullable(t.String({ pattern: TIME_PATTERN }))),
  reminderCadence: t.Optional(t.Nullable(tEnum(reminderCadences))),
});
export const UpdateRuleSchema = t.Composite([
  t.Partial(CreateRuleSchema),
  /** Pause or resume; `completed` is set by the scheduler only. */
  t.Object({ status: t.Optional(tEnum(["active", "paused"] as const)) }),
]);
export const SetRuleSharesSchema = t.Object({
  shares: t.Array(
    t.Object({
      personId: t.Integer({ minimum: 1 }),
      /** Their share per occurrence. */
      amount: t.Integer({ exclusiveMinimum: 0 }),
      /** Invite again someone who declined. */
      reinvite: t.Optional(t.Boolean()),
    }),
    { maxItems: 50 },
  ),
});
export const AcceptRuleShareSchema = t.Object({
  /** Omitted = matched by name, else "Shared expenses" (expenses only). */
  categoryId: t.Optional(t.Integer({ minimum: 1 })),
  accountId: t.Optional(t.Integer({ minimum: 1 })),
  bookId: t.Optional(t.Integer({ minimum: 1 })),
});

export type CreateRule = typeof CreateRuleSchema.static;
export type UpdateRule = typeof UpdateRuleSchema.static;
export type SetRuleShares = typeof SetRuleSharesSchema.static;
export type AcceptRuleShare = typeof AcceptRuleShareSchema.static;
