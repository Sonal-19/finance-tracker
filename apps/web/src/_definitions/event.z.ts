import type { EventInput } from "@/hooks/use-accounts";

import {
  isRangeOk,
  toNote,
  toOptionalAmount,
  zNameInput,
  zNoteInput,
  zOptionalAmountInput,
  zOptionalDateInput,
} from "./form-fields.z";

// Mirrors apps/api/src/lib/validations/event-validations.ts.

export type EventFormValues = {
  name: string;
  icon: string;
  color: string;
  startDate: string;
  endDate: string;
  budget: string;
  note: string;
  isActive: boolean;
};

export const zEventName = zNameInput(60);
export const zEventDate = zOptionalDateInput;
export const zEventBudget = zOptionalAmountInput;
export const zEventNote = zNoteInput(300);
export const BAD_RANGE = "End date must be after the start date.";

export const isEventReady = (v: EventFormValues) =>
  zEventName.safeParse(v.name).success &&
  isRangeOk(v.startDate, v.endDate) &&
  zEventBudget.safeParse(v.budget).success;

/** Today's request body (the name is sent as typed). */
export const toEventPayload = (v: EventFormValues): EventInput => ({
  name: v.name,
  icon: v.icon,
  color: v.color,
  startDate: v.startDate || null,
  endDate: v.endDate || null,
  budget: toOptionalAmount(v.budget),
  note: toNote(v.note),
  activation: v.isActive ? "active" : "inactive",
});
