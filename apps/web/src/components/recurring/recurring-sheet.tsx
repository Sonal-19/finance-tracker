import { CURRENCY_SYMBOL } from "$/lib/utils/currency";
import { formOptions, useSelector } from "@tanstack/react-form";
import { Bell } from "lucide-react";

import {
  BAD_END,
  blankRecurring,
  clampDays,
  isRecurringReady,
  type RecurringFormValues,
  recurringValuesOf,
  toRecurringPayload,
  toSharedCopyPayload,
  zRecurringAmount,
  zRecurringEnd,
  zRecurringNote,
  zRecurringStart,
} from "@/_definitions/recurring.z";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { useAppForm, withForm } from "@/components/forms/app-form";
import { useActiveAccounts } from "@/hooks/use-accounts";
import { useActiveBooks } from "@/hooks/use-books";
import { useCategories } from "@/hooks/use-categories";
import { type RecurringRule, useSaveRecurring } from "@/hooks/use-recurring";
import { useSheetSession } from "@/hooks/use-sheet-session";
import { describeReminder } from "@/lib/reminders";

import { FREQ_LABEL } from "./recurring-labels";

const FREQ_OPTIONS = Object.entries(FREQ_LABEL).map(([value, label]) => ({
  value: value as RecurringFormValues["frequency"],
  label,
}));

/** New / edit recurring entry. For one someone shared with me, only where
 * it's filed and the reminder can change. */
export function RecurringSheet({
  value,
  onClose,
}: {
  value: RecurringRule | "new" | null;
  onClose: () => void;
}) {
  const { open, shown, session } = useSheetSession(value);
  const copy = shown && shown !== "new" ? shown.sharedFrom : null;
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={shown === "new" ? "New recurring entry" : "Edit recurring entry"}
      description={
        copy
          ? `Shared by ${copy.ownerName}: they set the amount, schedule and label, and you're notified when they change. You choose where it's filed and the reminder.`
          : "Past dates from the start date are filled in automatically."
      }
    >
      {shown && <RecurringForm key={session} value={shown} onClose={onClose} />}
    </ResponsiveSheet>
  );
}

function RecurringForm({
  value,
  onClose,
}: {
  value: RecurringRule | "new";
  onClose: () => void;
}) {
  const { data: categories = [] } = useCategories();
  const { defaultAccount } = useActiveAccounts();
  const { defaultBook } = useActiveBooks();
  const save = useSaveRecurring();
  const rule = value === "new" ? null : value;
  /** Someone else's shared rule: they own the amount, schedule and label. */
  const copy = !!rule?.sharedFrom;

  const form = useAppForm({
    defaultValues: rule ? recurringValuesOf(rule) : blankRecurring(),
    onSubmit: async ({ value: v }) => {
      if (!isRecurringReady(v)) return;
      try {
        await save.mutateAsync(
          rule && copy
            ? { id: rule.id, ...toSharedCopyPayload(v) }
            : { id: rule?.id, ...toRecurringPayload(v) },
        );
      } catch {
        return; // the mutation's onError already told the user
      }
      onClose();
    },
  });
  const [type, startDate] = useSelector(
    form.store,
    (s) => [s.values.type, s.values.startDate] as const,
  );
  const ready = useSelector(form.store, (s) => isRecurringReady(s.values));
  const cats = categories.filter((c) => c.type === type);

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <fieldset disabled={copy} className="space-y-4 disabled:opacity-60">
        <legend className="sr-only">Amount and schedule</legend>
        <form.AppField
          name="type"
          listeners={{
            // Categories are per type: the old pick doesn't apply any more.
            onChange: () => form.setFieldValue("categoryId", null),
          }}
        >
          {(f) => (
            <f.SegmentedField
              legend="Type"
              options={
                [
                  { value: "debit", label: "Expense" },
                  { value: "credit", label: "Income" },
                ] as const
              }
            />
          )}
        </form.AppField>
        <div className="grid grid-cols-2 gap-3">
          <form.AppField
            name="amount"
            validators={{
              onChange: zRecurringAmount,
              onBlur: zRecurringAmount,
            }}
          >
            {(f) => (
              <f.AmountField
                label={`Amount (${CURRENCY_SYMBOL})`}
                placeholder="18000"
              />
            )}
          </form.AppField>
          <form.AppField name="frequency">
            {(f) => <f.SelectField label="Repeats" options={FREQ_OPTIONS} />}
          </form.AppField>
        </div>
      </fieldset>
      <form.AppField name="categoryId">
        {(f) => <f.CategoryField categories={cats} />}
      </form.AppField>
      <fieldset disabled={copy} className="space-y-4 disabled:opacity-60">
        <legend className="sr-only">Dates</legend>
        <div className="grid grid-cols-2 gap-3">
          <form.AppField
            name="startDate"
            validators={{ onChange: zRecurringStart, onBlur: zRecurringStart }}
          >
            {(f) => <f.DateField label="Start date" />}
          </form.AppField>
          <form.AppField
            name="endDate"
            validators={{
              onChangeListenTo: ["startDate"],
              onChange: ({ value: end, fieldApi }) => {
                const start = fieldApi.form.getFieldValue("startDate");
                return start && end && end < start ? BAD_END : undefined;
              },
              onBlur: zRecurringEnd,
            }}
          >
            {(f) => <f.DateField label="End date (optional)" min={startDate} />}
          </form.AppField>
        </div>
      </fieldset>
      <form.AppField name="accountId">
        {(f) => (
          <f.AccountField
            label={type === "credit" ? "Received in" : "Paid via"}
            fallback={defaultAccount?.id}
          />
        )}
      </form.AppField>
      <form.AppField name="bookId">
        {(f) => <f.BookField fallback={defaultBook?.id} />}
      </form.AppField>
      <ReminderFields form={form} />
      <form.AppField name="note" validators={{ onChange: zRecurringNote }}>
        {(f) => (
          <f.TextField
            label="Label"
            className={copy ? "opacity-60" : undefined}
            maxLength={500}
            disabled={copy}
            placeholder="e.g. Flat rent, Netflix"
          />
        )}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton
          size="lg"
          className="w-full"
          disabled={!ready}
          pending="Saving…"
        >
          Save
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}

const recurringOptions = formOptions({ defaultValues: blankRecurring() });

/** When to be reminded before the entry posts. */
const ReminderFields = withForm({
  ...recurringOptions,
  render: function Render({ form }) {
    const summary = useSelector(form.store, (s) =>
      describeReminder({
        ...s.values,
        reminderDaysBefore: Number(s.values.reminderDaysBefore || 0),
      }),
    );
    const [mode, hasDays] = useSelector(
      form.store,
      (s) =>
        [s.values.reminder, Number(s.values.reminderDaysBefore) > 0] as const,
    );
    return (
      <fieldset className="min-w-0 space-y-3 rounded-xl border p-3">
        <legend className="sr-only">Reminder</legend>
        <div className="flex items-center justify-between gap-2">
          <span
            aria-hidden
            className="flex items-center gap-1.5 text-sm leading-none font-medium"
          >
            <Bell className="size-4" /> Reminder
          </span>
          <span className="text-xs text-muted-foreground">{summary}</span>
        </div>
        <form.AppField name="reminder">
          {(f) => (
            <f.SegmentedField
              legend="Remind me"
              size="sm"
              options={
                [
                  { value: "default", label: "3 days before" },
                  { value: "custom", label: "Custom" },
                  { value: "off", label: "Off" },
                ] as const
              }
            />
          )}
        </form.AppField>
        {mode === "custom" && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <form.AppField name="reminderDaysBefore">
                {(f) => (
                  <f.TextField
                    label="Days before"
                    inputMode="numeric"
                    transform={clampDays}
                  />
                )}
              </form.AppField>
              <form.AppField name="reminderTime">
                {(f) => <f.TimeField label="At" />}
              </form.AppField>
            </div>
            {hasDays && (
              <form.AppField name="reminderCadence">
                {(f) => (
                  <f.SegmentedField
                    legend="How often"
                    size="sm"
                    options={
                      [
                        { value: "daily", label: "Every day until due" },
                        { value: "once", label: "Just once" },
                      ] as const
                    }
                  />
                )}
              </form.AppField>
            )}
          </div>
        )}
      </fieldset>
    );
  },
});
