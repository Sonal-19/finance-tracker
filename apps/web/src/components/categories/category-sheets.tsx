import { useSelector } from "@tanstack/react-form";

import {
  type CategoryFormValues,
  isCategoryReady,
  toCategoryPayload,
  zCategoryName,
} from "@/_definitions/category.z";
import {
  CategoryIcon,
  COLORS,
  ICON_NAMES,
} from "@/components/common/category-icon";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { useAppForm } from "@/components/forms/app-form";
import { Button } from "@/components/ui/button";
import {
  type Category,
  useDeleteCategory,
  useSaveCategory,
} from "@/hooks/use-categories";
import { useSheetSession } from "@/hooks/use-sheet-session";
import type { TxnType } from "@/hooks/use-transactions";
import { cn } from "@/lib/utils";

/** New / edit category. */
export function CategorySheet({
  value,
  defaultType,
  onClose,
}: {
  value: Category | "new" | null;
  defaultType: TxnType;
  onClose: () => void;
}) {
  const { open, shown, session } = useSheetSession(value);
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={shown === "new" ? "New category" : "Edit category"}
    >
      {shown && (
        <CategoryForm
          key={session}
          value={shown}
          defaultType={defaultType}
          onClose={onClose}
        />
      )}
    </ResponsiveSheet>
  );
}

function CategoryForm({
  value,
  defaultType,
  onClose,
}: {
  value: Category | "new";
  defaultType: TxnType;
  onClose: () => void;
}) {
  const save = useSaveCategory();
  const isNew = value === "new";
  const form = useAppForm({
    defaultValues: (isNew
      ? {
          name: "",
          type: defaultType,
          icon: "shopping-cart",
          color: COLORS[12]!,
        }
      : {
          name: value.name,
          type: value.type,
          icon: value.icon,
          color: value.color,
        }) as CategoryFormValues,
    onSubmit: async ({ value: v }) => {
      try {
        await save.mutateAsync({
          id: isNew ? undefined : value.id,
          ...toCategoryPayload(v),
        });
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
  const ready = useSelector(form.store, (s) => isCategoryReady(s.values));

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
          validators={{ onChange: zCategoryName, onBlur: zCategoryName }}
        >
          {(f) => (
            <f.TextField
              label="Name"
              className="flex-1"
              maxLength={40}
              placeholder="e.g. Gym"
            />
          )}
        </form.AppField>
      </div>
      {isNew && (
        <form.AppField name="type">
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
      )}
      <form.AppField name="icon">
        {(f) => (
          <f.IconField
            icons={ICON_NAMES}
            color={color}
            showLegend
            className="grid-cols-8 gap-1.5"
          />
        )}
      </form.AppField>
      <form.AppField name="color">
        {(f) => <f.ColorField colors={COLORS} showLegend size="size-8" />}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton
          size="lg"
          className="w-full"
          disabled={!ready}
          pending="Saving…"
        >
          Save category
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}

/** Delete a category, moving its transactions to another one first. */
export function DeleteCategorySheet({
  value,
  all,
  onClose,
}: {
  value: Category | null;
  all: Category[];
  onClose: () => void;
}) {
  const { open, shown, session } = useSheetSession(value);
  const inUse = (shown?.txnCount ?? 0) > 0;
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={`Delete "${shown?.name}"?`}
      description={
        inUse
          ? `It's used by ${shown?.txnCount} transaction(s). Move them to another category first.`
          : "This can't be undone."
      }
    >
      {shown && (
        <DeleteCategoryForm
          key={session}
          value={shown}
          all={all}
          onClose={onClose}
        />
      )}
    </ResponsiveSheet>
  );
}

function DeleteCategoryForm({
  value,
  all,
  onClose,
}: {
  value: Category;
  all: Category[];
  onClose: () => void;
}) {
  const del = useDeleteCategory();
  const inUse = value.txnCount > 0;
  const others = all.filter((c) => c.type === value.type && c.id !== value.id);
  const form = useAppForm({
    defaultValues: { reassignTo: null as number | null },
    onSubmit: async ({ value: v }) => {
      try {
        await del.mutateAsync({
          id: value.id,
          reassignTo: v.reassignTo ?? undefined,
        });
      } catch {
        return; // the mutation's onError already told the user
      }
      onClose();
    },
  });
  const picked = useSelector(form.store, (s) => s.values.reassignTo !== null);

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      {inUse && (
        <form.Field name="reassignTo">
          {(f) => (
            <fieldset className="min-w-0">
              <legend className="sr-only">Move them to</legend>
              <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto">
                {others.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={f.state.value === c.id}
                    onClick={() => f.handleChange(c.id)}
                    className={cn(
                      "flex items-center gap-2 rounded-xl border p-2 text-left text-sm",
                      f.state.value === c.id && "border-ring bg-accent",
                    )}
                  >
                    <CategoryIcon icon={c.icon} color={c.color} size="sm" />
                    <span className="truncate">{c.name}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          )}
        </form.Field>
      )}
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          className="flex-1"
          onClick={onClose}
        >
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton
            variant="destructive"
            className="flex-1"
            disabled={inUse && !picked}
            pending="Deleting…"
          >
            {inUse ? "Move & delete" : "Delete"}
          </form.SubmitButton>
        </form.AppForm>
      </div>
    </form>
  );
}
