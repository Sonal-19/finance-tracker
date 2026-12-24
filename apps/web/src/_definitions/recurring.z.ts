import { MAX_DAYS_BEFORE } from "$/lib/utils/reminders";
import { z } from "zod";

import type { RecurringInput, RecurringRule } from "@/hooks/use-recurring";
import type { TxnType } from "@/hooks/use-transactions";
import { fromAmount, todayStr, ymd } from "@/lib/format";

import {
  inputToAmount,
  isRangeOk,
  toNote,
  zAmountInput,
  zDateInput,
  zNoteInput,
  zOptionalDateInput,
} from "./form-fields.z";

export type RecurringFormValues = {
  type: TxnType;
  amount: string;
  categoryId: number | null;
  accountId: number | null;
  bookId: number | null;
  note: string;
  frequency: RecurringInput["frequency"];
  startDate: string;
  endDate: string;
  reminder: NonNullable<RecurringInput["reminder"]>;
  reminderDaysBefore: string;
  reminderTime: string;
  reminderCadence: NonNullable<RecurringInput["reminderCadence"]>;
};

export const zRecurringAmount = zAmountInput("Enter an amount");
export const zRecurringStart = zDateInput;
export const zRecurringEnd = zOptionalDateInput;
export const zRecurringNote = zNoteInput(500);
export const BAD_END = "The end date is before the start date.";

export const clampDays = (raw: string) => {
  const digits = raw.replace(/\D/g, "");
  return digits === "" ? "" : String(Math.min(MAX_DAYS_BEFORE, Number(digits)));
};

export const blankRecurring = (): RecurringFormValues => ({
  type: "debit",
  amount: "",
  categoryId: null,
  accountId: null,
  bookId: null,
  note: "",
  frequency: "monthly",
  startDate: todayStr(),
  endDate: "",
  reminder: "default",
  reminderDaysBefore: "3",
  reminderTime: "09:00",
  reminderCadence: "daily",
});

export const recurringValuesOf = (r: RecurringRule): RecurringFormValues => ({
  type: r.type,
  amount: String(fromAmount(r.amount)),
  categoryId: r.categoryId,
  accountId: r.accountId,
  bookId: r.bookId,
  note: r.note ?? "",
  frequency: r.frequency,
  startDate: ymd(r.startDate),
  endDate: r.endDate ? ymd(r.endDate) : "",
  reminder: r.reminder,
  reminderDaysBefore: String(r.reminderDaysBefore ?? 3),
  reminderTime: r.reminderTime ?? "09:00",
  reminderCadence: r.reminderCadence ?? "daily",
});

export const isRecurringReady = (v: RecurringFormValues) =>
  zRecurringAmount.safeParse(v.amount).success &&
  v.categoryId !== null &&
  zRecurringStart.safeParse(v.startDate).success &&
  isRangeOk(v.startDate, v.endDate);

const reminderOf = (v: RecurringFormValues) => ({
  reminder: v.reminder,
  reminderDaysBefore: Number(v.reminderDaysBefore || 0),
  reminderTime: v.reminderTime,
  reminderCadence: v.reminderCadence,
});

export const toRecurringPayload = (v: RecurringFormValues): RecurringInput => ({
  type: v.type,
  amount: inputToAmount(v.amount),
  categoryId: v.categoryId as number,
  ...(v.accountId && { accountId: v.accountId }),
  ...(v.bookId && { bookId: v.bookId }),
  note: toNote(v.note),
  frequency: v.frequency,
  startDate: v.startDate,
  endDate: v.endDate || null,
  ...reminderOf(v),
});

export const toSharedCopyPayload = (v: RecurringFormValues) => ({
  categoryId: v.categoryId as number,
  accountId: v.accountId ?? undefined,
  bookId: v.bookId ?? undefined,
  ...reminderOf(v),
});

export type ShareRow = { personId: number; amount: string; reinvite?: boolean };
export type ShareRuleFormValues = { rows: ShareRow[] };

export const zShareRowAmount = zAmountInput("Enter their share");
export const zShareRows = z.array(z.unknown()).max(50, "At most 50 people");

export const isShareRuleReady = (v: ShareRuleFormValues) =>
  v.rows.every((r) => zShareRowAmount.safeParse(r.amount).success) &&
  zShareRows.safeParse(v.rows).success;

export const toShareRulePayload = (v: ShareRuleFormValues) => ({
  shares: v.rows.map((r) => ({
    personId: r.personId,
    amount: inputToAmount(r.amount),
    ...(r.reinvite && { reinvite: true }),
  })),
});

export type AcceptShareFormValues = {
  categoryId: number | null;
  accountId: number | null;
  bookId: number | null;
};

export const isAcceptReady = (v: AcceptShareFormValues, type: TxnType) =>
  type !== "credit" || v.categoryId !== null;

export const toAcceptPayload = (v: AcceptShareFormValues) => ({
  categoryId: v.categoryId ?? undefined,
  accountId: v.accountId ?? undefined,
  bookId: v.bookId ?? undefined,
});
