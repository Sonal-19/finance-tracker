import { CURRENCY_SYMBOL } from "$/lib/utils/currency";
import { useSelector } from "@tanstack/react-form";

import {
  BAD_RANGE,
  type EventFormValues,
  isEventReady,
  toEventPayload,
  zEventBudget,
  zEventDate,
  zEventName,
  zEventNote,
} from "@/_definitions/event.z";
import { CategoryIcon, COLORS } from "@/components/common/category-icon";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { useAppForm } from "@/components/forms/app-form";
import { type EventInput, useSaveEvent } from "@/hooks/use-accounts";
import { useSheetSession } from "@/hooks/use-sheet-session";
import { EVENT_ICONS } from "@/lib/accounts";
import { fromAmount, todayStr } from "@/lib/format";

export type EditableEvent = EventInput & { id?: number };

/** Create / edit an occasion (festival, wedding, trip…). */
export function EventSheet({
  value,
  onClose,
}: {
  value: EditableEvent | null;
  onClose: () => void;
}) {
  const { open, shown, session } = useSheetSession(value);
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={shown?.id ? "Edit event" : "New event"}
      description="Group everything you spend on one occasion — food, clothes, groceries, travel."
    >
      {shown && <EventForm key={session} value={shown} onClose={onClose} />}
    </ResponsiveSheet>
  );
}

function EventForm({
  value,
  onClose,
}: {
  value: EditableEvent;
  onClose: () => void;
}) {
  const save = useSaveEvent();
  const form = useAppForm({
    defaultValues: {
      name: value.name,
      icon: value.icon,
      color: value.color,
      startDate: value.startDate ?? "",
      endDate: value.endDate ?? "",
      budget: value.budget ? String(fromAmount(value.budget)) : "",
      note: value.note ?? "",
      isActive: value.activation === "active",
    } as EventFormValues,
    onSubmit: async ({ value: v }) => {
      if (!isEventReady(v)) return;
      try {
        await save.mutateAsync({ id: value.id, ...toEventPayload(v) });
      } catch {
        return; // the mutation's onError already told the user
      }
      onClose();
    },
  });
  const [icon, color, startDate, hasEnd] = useSelector(
    form.store,
    (s) =>
      [
        s.values.icon,
        s.values.color,
        s.values.startDate,
        !!s.values.endDate,
      ] as const,
  );
  const ready = useSelector(form.store, (s) => isEventReady(s.values));

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <div className="flex items-end gap-3">
        <CategoryIcon icon={icon} color={color} size="lg" />
        <form.AppField
          name="name"
          validators={{ onChange: zEventName, onBlur: zEventName }}
        >
          {(f) => (
            <f.TextField
              label="Event name"
              className="flex-1"
              maxLength={60}
              placeholder="Diwali mela, Riya's wedding, Goa trip…"
            />
          )}
        </form.AppField>
      </div>
      <form.AppField name="icon">
        {(f) => <f.IconField icons={EVENT_ICONS} color={color} />}
      </form.AppField>
      <form.AppField name="color">
        {(f) => <f.ColorField colors={COLORS.slice(0, 14)} />}
      </form.AppField>
      <div className="grid grid-cols-2 gap-3">
        <form.AppField name="startDate" validators={{ onBlur: zEventDate }}>
          {(f) => <f.DateField label="Starts (optional)" />}
        </form.AppField>
        <form.AppField
          name="endDate"
          validators={{
            onChangeListenTo: ["startDate"],
            onChange: ({ value: end, fieldApi }) => {
              const start = fieldApi.form.getFieldValue("startDate");
              return start && end && end < start ? BAD_RANGE : undefined;
            },
            onBlur: zEventDate,
          }}
        >
          {(f) => (
            <f.DateField label="Ends (optional)" min={startDate || undefined} />
          )}
        </form.AppField>
      </div>
      <form.AppField name="budget" validators={{ onChange: zEventBudget }}>
        {(f) => (
          <f.AmountField
            label={`Budget (optional, ${CURRENCY_SYMBOL})`}
            hint="We'll warn you as you get close."
            placeholder="5000"
          />
        )}
      </form.AppField>
      <form.AppField name="isActive">
        {(f) => (
          <f.SwitchField
            label="Happening now"
            hint={`New transactions are tagged to this event until you turn it off${hasEnd ? " or it ends" : ""}.`}
            onToggle={(on) => {
              // Turning it on with no dates starts it today.
              if (on && !form.getFieldValue("startDate"))
                form.setFieldValue("startDate", todayStr());
            }}
          />
        )}
      </form.AppField>
      <form.AppField name="note" validators={{ onChange: zEventNote }}>
        {(f) => <f.TextField label="Note (optional)" maxLength={300} />}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton
          size="lg"
          className="w-full"
          disabled={!ready}
          pending="Saving…"
        >
          {value.id ? "Save event" : "Create event"}
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
