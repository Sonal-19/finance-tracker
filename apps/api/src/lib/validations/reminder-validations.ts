import { reminderRepeats } from "$/db/schema";
import { TIME_PATTERN } from "$/lib/utils/reminders";
import { tEnum } from "$/lib/utils/schema";
import { t } from "elysia";

import { tDate, tNote } from "./_common";

export const CreateReminderSchema = t.Object({
  title: t.String({ minLength: 1, maxLength: 120 }),
  note: tNote(500),
  date: tDate,
  time: t.String({ pattern: TIME_PATTERN }),
  repeat: tEnum(reminderRepeats),
});
export const UpdateReminderSchema = t.Composite([
  t.Partial(CreateReminderSchema),
  t.Object({ status: t.Optional(tEnum(["active", "paused"] as const)) }),
]);

const ids = t.Array(t.Integer({ minimum: 1 }), { maxItems: 200 });
/** No ids = all. */
export const MarkReadSchema = t.Object({ ids: t.Optional(ids) });
export const MarkUnreadSchema = t.Object({
  ids: t.Array(t.Integer({ minimum: 1 }), { minItems: 1, maxItems: 200 }),
});

export type CreateReminder = typeof CreateReminderSchema.static;
export type UpdateReminder = typeof UpdateReminderSchema.static;
