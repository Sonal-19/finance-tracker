import { useSelector } from "@tanstack/react-form";

import { CategoryIcon } from "@/components/common/category-icon";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { useAppForm } from "@/components/forms/app-form";
import { useCategories } from "@/hooks/use-categories";
import { useSheetSession } from "@/hooks/use-sheet-session";
import { type SharedSplit, useSetSharedAdded } from "@/hooks/use-splits";
import { formatAmount } from "@/lib/format";

/**
 * Where a split someone tagged me on goes in my own books. Opened when
 * none of my categories matched theirs, or when I tap the category chip.
 * "Always" saves a rule so their next splits from that category go there
 * too (and moves copies still sitting in "Shared expenses").
 */
export function SharedCategorySheet({
  split,
  onClose,
}: {
  split: SharedSplit | null;
  onClose: () => void;
}) {
  const { open, shown, session } = useSheetSession(split);
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Which category is this?"
      description={
        shown
          ? `Your share of “${shown.description}” (${formatAmount(shown.myShare)}) is added to your expenses here.`
          : undefined
      }
    >
      {shown && (
        <SharedCategoryForm key={session} split={shown} onClose={onClose} />
      )}
    </ResponsiveSheet>
  );
}

function SharedCategoryForm({
  split,
  onClose,
}: {
  split: SharedSplit;
  onClose: () => void;
}) {
  const { data: categories = [] } = useCategories();
  const save = useSetSharedAdded();
  const debit = categories.filter((c) => c.type === "debit");
  const owner = split.ownerName.split(" ")[0] ?? "";
  const source = split.sourceCategory;
  const form = useAppForm({
    defaultValues: {
      categoryId:
        split.categoryMatch === "unmatched"
          ? null
          : (split.suggestedCategoryId ?? split.category?.id ?? null),
      always: true,
    } as { categoryId: number | null; always: boolean },
    onSubmit: async ({ value }) => {
      if (!value.categoryId) return;
      try {
        await save.mutateAsync({
          id: split.id,
          decision: "added",
          categoryId: value.categoryId,
          remember: source && value.always ? "always" : "split",
        });
      } catch {
        return; // the mutation's onError already told the user
      }
      onClose();
    },
  });
  const picked = useSelector(form.store, (s) => !!s.values.categoryId);

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      {source && (
        <p className="flex items-center gap-2 rounded-xl bg-muted/60 px-3 py-2 text-sm">
          <CategoryIcon icon={source.icon} color={source.color} size="sm" />
          <span>
            {owner} filed it under <b>{source.name}</b>
            {split.categoryMatch === "unmatched" && ", which you don't have"}
          </span>
        </p>
      )}
      <form.AppField name="categoryId">
        {(f) => (
          <f.CategoryField
            categories={debit}
            legend="Your category"
            showLegend={false}
          />
        )}
      </form.AppField>
      {source && (
        <form.AppField name="always">
          {(f) => (
            <f.SwitchField
              label={`Always use this for ${owner}'s ${source.name}`}
              hint="Their next splits go here without asking."
              className="rounded-xl border p-3"
            />
          )}
        </form.AppField>
      )}
      <form.AppForm>
        <form.SubmitButton
          size="lg"
          className="w-full"
          disabled={!picked}
          pending="Saving…"
        >
          Add to my expenses
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
