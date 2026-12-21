import { useSelector } from "@tanstack/react-form";
import { format } from "date-fns";
import { BellRing } from "lucide-react";

import {
  isReminderReady,
  type ReminderFormValues,
  toReminderPayload,
  zReminderDate,
  zReminderNote,
  zReminderTime,
  zReminderTitle,
} from "@/_definitions/reminder.z";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { timeLabel } from "@/components/common/time-input";
import { useAppForm } from "@/components/forms/app-form";
import {
  type Reminder,
  useCreateReminder,
  useUpdateReminder,
} from "@/hooks/use-reminders";
import { useSheetSession } from "@/hooks/use-sheet-session";
import { formatDate, todayStr } from "@/lib/format";

import { REPEAT_LABEL } from "./reminder-labels";

const REPEAT_OPTIONS = (Object.keys(REPEAT_LABEL) as Reminder["repeat"][]).map(
  (v) => ({
    value: v,
    label: v === "once" ? "Once" : REPEAT_LABEL[v].replace("Every ", ""),
  }),
);

/** One hour from now, rounded up to the next 5 minutes. */
function soon() {
  const d = new Date(Date.now() + 60 * 60_000);
  d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5, 0, 0);
  return { date: format(d, "yyyy-MM-dd"), time: format(d, "HH:mm") };
}

/** New / edit a reminder of my own. */
export function ReminderSheet({
  value,
  onClose,
}: {
  value: Reminder | "new" | null;
  onClose: () => void;
}) {
  const { open, shown, session } = useSheetSession(value);
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={shown === "new" ? "New reminder" : "Edit reminder"}
      description="You get a notification at this time, on every device with notifications on."
    >
      {shown && <ReminderForm key={session} value={shown} onClose={onClose} />}
    </ResponsiveSheet>
  );
}

function ReminderForm({
  value,
  onClose,
}: {
  value: Reminder | "new";
  onClose: () => void;
}) {
  const create = useCreateReminder();
  const update = useUpdateReminder();
  const form = useAppForm({
    defaultValues: (value === "new"
      ? { title: "", note: "", ...soon(), repeat: "once" }
      : {
          title: value.title,
          note: value.note ?? "",
          date: value.date,
          time: value.time,
          repeat: value.repeat,
        }) as ReminderFormValues,
    onSubmit: async ({ value: v }) => {
      const body = toReminderPayload(v);
      try {
        if (value === "new") await create.mutateAsync(body);
        else await update.mutateAsync({ id: value.id, ...body });
      } catch {
        return; // the mutation's onError already told the user
      }
      onClose();
    },
  });
  const [repeat, date, time] = useSelector(
    form.store,
    (s) => [s.values.repeat, s.values.date, s.values.time] as const,
  );
  const ready = useSelector(form.store, (s) => isReminderReady(s.values));

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <form.AppField
        name="title"
        validators={{ onChange: zReminderTitle, onBlur: zReminderTitle }}
      >
        {(f) => (
          <f.TextField
            label="Remind me to"
            maxLength={120}
            placeholder="e.g. Pay credit card bill"
          />
        )}
      </form.AppField>
      <div className="grid grid-cols-2 gap-3">
        <form.AppField
          name="date"
          validators={{ onChange: zReminderDate, onBlur: zReminderDate }}
        >
          {(f) => (
            <f.DateField
              label="Date"
              min={repeat === "once" ? todayStr() : undefined}
            />
          )}
        </form.AppField>
        <form.AppField name="time" validators={{ onChange: zReminderTime }}>
          {(f) => <f.TimeField label="Time" />}
        </form.AppField>
      </div>
      <form.AppField name="repeat">
        {(f) => (
          <f.SegmentedField
            legend="Repeat"
            size="sm"
            options={REPEAT_OPTIONS}
          />
        )}
      </form.AppField>
      <form.AppField name="note" validators={{ onChange: zReminderNote }}>
        {(f) => (
          <f.TextareaField
            label="Note (optional)"
            maxLength={500}
            rows={2}
            placeholder="Shown in the notification"
          />
        )}
      </form.AppField>
      <p className="text-xs text-muted-foreground">
        {repeat === "once"
          ? `Once on ${date ? formatDate(date) : "…"} at ${timeLabel(time)}.`
          : `${REPEAT_LABEL[repeat]} at ${timeLabel(time)}, starting ${date ? formatDate(date) : "…"}.`}
      </p>
      <form.AppForm>
        <form.SubmitButton
          size="lg"
          className="w-full"
          disabled={!ready}
          pending="Saving…"
        >
          <BellRing /> Save reminder
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
