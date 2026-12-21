import { tEnum } from "$/lib/utils/schema";
import { t } from "elysia";

import { tColor, tDate, tIcon, tNote } from "./_common";

export const CreateEventSchema = t.Object({
  name: t.String({ minLength: 1, maxLength: 60 }),
  icon: tIcon,
  color: tColor,
  startDate: t.Optional(t.Nullable(tDate)),
  endDate: t.Optional(t.Nullable(tDate)),
  /** null = no budget. */
  budget: t.Optional(t.Nullable(t.Integer({ exclusiveMinimum: 0 }))),
  note: tNote(300),
  /** `active` makes this the event new transactions default to. */
  activation: t.Optional(tEnum(["active", "inactive"] as const)),
});
export const UpdateEventSchema = t.Partial(CreateEventSchema);

export type CreateEvent = typeof CreateEventSchema.static;
export type UpdateEvent = typeof UpdateEventSchema.static;
