import { useSelector } from "@tanstack/react-form";

import {
  type BookFormValues,
  isBookReady,
  toBookPayload,
  zBookName,
  zBookNote,
} from "@/_definitions/book.z";
import { CategoryIcon, COLORS } from "@/components/common/category-icon";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { useAppForm } from "@/components/forms/app-form";
import { type BookInput, useSaveBook } from "@/hooks/use-books";
import { useSheetSession } from "@/hooks/use-sheet-session";
import { BOOK_ICONS } from "@/lib/accounts";

export type EditableBook = BookInput & { id?: number };

const TOTALS = [
  {
    value: "included",
    label: "Counts in my totals",
    hint: "My own spending, like Family or Home. Shows in my reports and budgets.",
  },
  {
    value: "separate",
    label: "Kept separate",
    hint: "Paid on someone's behalf, like Office. Left out of my reports; tracks what I'm yet to get back.",
  },
] as const;

/** Create / edit a book (Personal, Family, Office…). */
export function BookSheet({
  value,
  onClose,
}: {
  value: EditableBook | null;
  onClose: () => void;
}) {
  const { open, shown, session } = useSheetSession(value);
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={shown?.id ? "Edit book" : "New book"}
      description="Keep entries for the family, the office or a side business in one place."
    >
      {shown && <BookForm key={session} value={shown} onClose={onClose} />}
    </ResponsiveSheet>
  );
}

function BookForm({
  value,
  onClose,
}: {
  value: EditableBook;
  onClose: () => void;
}) {
  const save = useSaveBook();
  const form = useAppForm({
    defaultValues: {
      name: value.name,
      icon: value.icon,
      color: value.color,
      note: value.note ?? "",
      totals: value.totals,
    } as BookFormValues,
    onSubmit: async ({ value: v }) => {
      try {
        await save.mutateAsync({ id: value.id, ...toBookPayload(v) });
      } catch {
        return; // the mutation's onError already told the user
      }
      onClose();
    },
  });
  const [icon, color] = useSelector(
    form.store,
    (s) => [s.values.icon, s.values.color] as const,
  );
  const ready = useSelector(form.store, (s) => isBookReady(s.values));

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
          validators={{ onChange: zBookName, onBlur: zBookName }}
        >
          {(f) => (
            <f.TextField
              label="Book name"
              className="flex-1"
              maxLength={40}
              placeholder="Family, Office, Shop…"
            />
          )}
        </form.AppField>
      </div>
      <form.AppField name="icon">
        {(f) => <f.IconField icons={BOOK_ICONS} color={color} />}
      </form.AppField>
      <form.AppField name="color">
        {(f) => <f.ColorField colors={COLORS.slice(0, 14)} />}
      </form.AppField>
      <form.AppField name="totals">
        {(f) => (
          <f.OptionCardsField legend="Whose money is it?" options={TOTALS} />
        )}
      </form.AppField>
      <form.AppField name="note" validators={{ onChange: zBookNote }}>
        {(f) => <f.TextField label="Note (optional)" maxLength={300} />}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton
          size="lg"
          className="w-full"
          disabled={!ready}
          pending="Saving…"
        >
          {value.id ? "Save changes" : "Add book"}
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
