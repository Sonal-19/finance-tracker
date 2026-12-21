import { CURRENCY_SYMBOL } from "$/lib/utils/currency";
import { useSelector } from "@tanstack/react-form";

import {
  type BudgetFormValues,
  isBudgetReady,
  toBudgetPayload,
  toOverallBudgetPayload,
  zBudgetAmount,
  zOverallBudget,
} from "@/_definitions/budget.z";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { useAppForm } from "@/components/forms/app-form";
import { useSaveBudget } from "@/hooks/use-budgets";
import { useCategories } from "@/hooks/use-categories";
import { useUpdateProfile } from "@/hooks/use-profile";
import { useSheetSession } from "@/hooks/use-sheet-session";
import { fromAmount } from "@/lib/format";

export type BudgetTarget = { categoryId?: number; amount?: number };

/** Add or change one category's monthly limit. */
export function CategoryBudgetSheet({
  value,
  onClose,
  taken,
}: {
  value: BudgetTarget | null;
  onClose: () => void;
  /** Categories that already have a budget (not offered for a new one). */
  taken: number[];
}) {
  const { open, shown, session } = useSheetSession(value);
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={shown?.categoryId ? "Edit budget" : "New category budget"}
    >
      {shown && (
        <CategoryBudgetForm
          key={session}
          value={shown}
          taken={taken}
          onClose={onClose}
        />
      )}
    </ResponsiveSheet>
  );
}

function CategoryBudgetForm({
  value,
  taken,
  onClose,
}: {
  value: BudgetTarget;
  taken: number[];
  onClose: () => void;
}) {
  const { data: categories = [] } = useCategories();
  const save = useSaveBudget();
  const editingExisting = !!value.categoryId;
  const options = categories.filter(
    (c) =>
      c.type === "debit" &&
      (editingExisting ? c.id === value.categoryId : !taken.includes(c.id)),
  );
  const form = useAppForm({
    defaultValues: {
      categoryId: value.categoryId ?? null,
      amount: value.amount ? String(fromAmount(value.amount)) : "",
    } as BudgetFormValues,
    onSubmit: async ({ value: v }) => {
      if (!isBudgetReady(v)) return;
      try {
        await save.mutateAsync(toBudgetPayload(v));
      } catch {
        return; // the mutation's onError already told the user
      }
      onClose();
    },
  });
  const ready = useSelector(form.store, (s) => isBudgetReady(s.values));

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <form.AppField name="categoryId">
        {(f) => <f.CategoryField categories={options} showLegend={false} />}
      </form.AppField>
      <form.AppField
        name="amount"
        validators={{ onChange: zBudgetAmount, onBlur: zBudgetAmount }}
      >
        {(f) => (
          <f.AmountField
            label={`Monthly limit (${CURRENCY_SYMBOL})`}
            placeholder="5000"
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
          Save budget
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}

/** The one limit across all categories (empty removes it). */
export function OverallBudgetSheet({
  open,
  onOpenChange,
  current,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  current: number | null;
}) {
  const { session } = useSheetSession(open);
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Overall monthly budget"
      description="The total you plan to spend each month across all categories."
    >
      <OverallBudgetForm
        key={session}
        current={current}
        onDone={() => onOpenChange(false)}
      />
    </ResponsiveSheet>
  );
}

function OverallBudgetForm({
  current,
  onDone,
}: {
  current: number | null;
  onDone: () => void;
}) {
  const update = useUpdateProfile();
  const form = useAppForm({
    defaultValues: { amount: current ? String(fromAmount(current)) : "" },
    onSubmit: async ({ value }) => {
      try {
        await update.mutateAsync(toOverallBudgetPayload(value.amount));
      } catch {
        return; // the mutation's onError already told the user
      }
      onDone();
    },
  });
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <form.AppField name="amount" validators={{ onChange: zOverallBudget }}>
        {(f) => (
          <f.AmountField
            label={`Amount (${CURRENCY_SYMBOL})`}
            hint="Leave empty to remove."
            placeholder="40000"
          />
        )}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton size="lg" className="w-full" pending="Saving…">
          Save
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
