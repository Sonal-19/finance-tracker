import { z } from "zod";

import type { NewReminder, Reminder } from "@/hooks/use-reminders";

import { toNote, zDateInput, zNameInput, zNoteInput } from "./form-fields.z";

// Mirrors apps/api/src/lib/validations/reminder-validations.ts.

export type ReminderFormValues = {
  title: string;
  note: string;
  date: string;
  time: string;
  repeat: Reminder["repeat"];
};

export const zReminderTitle = zNameInput(120, "What should we remind you of?");
export const zReminderNote = zNoteInput(500);
export const zReminderDate = zDateInput;
export const zReminderTime = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick a time");

export const isReminderReady = (v: ReminderFormValues) =>
  zReminderTitle.safeParse(v.title).success &&
  zReminderDate.safeParse(v.date).success;

/** Today's request body. */
export const toReminderPayload = (v: ReminderFormValues): NewReminder => ({
  title: v.title.trim(),
  note: toNote(v.note),
  date: v.date,
  time: v.time,
  repeat: v.repeat,
});
