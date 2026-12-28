import type { TxnType } from "$/db/schema/enums";
import { useState } from "react";

import { zCategoryName } from "@/_definitions/category.z";
import {
  inputToAmount,
  toNote,
  zAmountInput,
  zDateInput,
  zNoteInput,
} from "@/_definitions/form-fields.z";
import { SectionCard } from "@/components/app/section-card";
import { useAppForm } from "@/components/forms/app-form";
import { Button } from "@/components/ui/button";
import {
  type AgentOverview,
  useAgentAddCategory,
  useAgentAddTxn,
} from "@/hooks/use-agent-session";
import { ApiError } from "@/lib/api";
import { formatAmount } from "@/lib/format";
import { onError, savedToast } from "@/lib/mutation-feedback";

const TYPES: { value: TxnType; label: string }[] = [
  { value: "debit", label: "Expense" },
  { value: "credit", label: "Income" },
];

const choices = (rows: { id: number; name: string }[]) =>
  rows.map((r) => ({ value: String(r.id), label: r.name }));

type NewTxn = Parameters<ReturnType<typeof useAgentAddTxn>["mutateAsync"]>[0];
type Similar = {
  id: number;
  date: string;
  amount: number;
  note: string | null;
  category: string;
};

export function AddTransaction({ data }: { data: AgentOverview }) {
  const add = useAgentAddTxn();
  const [held, setHeld] = useState<{ body: NewTxn; similar: Similar[] } | null>(
    null,
  );
  async function send(body: NewTxn) {
    try {
      const t = await add.mutateAsync(body);
      savedToast(`Added ${formatAmount(t?.amount)}`);
      setHeld(null);
      return true;
    } catch (e) {
      const similar = (e as ApiError).data as { similar?: Similar[] } | null;
      if (e instanceof ApiError && e.status === 409 && similar?.similar)
        setHeld({ body, similar: similar.similar });
      else onError(e as Error);
      return false;
    }
  }
  const form = useAppForm({
    defaultValues: {
      type: "debit" as TxnType,
      amount: "",
      categoryId: String(
        data.categories.find((c) => c.type === "debit")?.id ?? "",
      ),
      accountId: String(data.accounts.find((a) => a.default)?.id ?? ""),
      date: data.today,
      note: "",
    },
    onSubmit: async ({ value, formApi }) => {
      const body: NewTxn = {
        type: value.type,
        amount: inputToAmount(value.amount),
        categoryId: Number(value.categoryId),
        ...(value.accountId && { accountId: Number(value.accountId) }),
        date: value.date,
        note: toNote(value.note),
        clientId: crypto.randomUUID(),
      };
      if (await send(body)) {
        formApi.setFieldValue("amount", "");
        formApi.setFieldValue("note", "");
        formApi.setFieldMeta("amount", (m) => ({ ...m, isTouched: false }));
      }
    },
  });
  return (
    <SectionCard title="Add a transaction">
      {held && (
        <div
          role="alert"
          className="mb-4 space-y-2 rounded-xl bg-accent p-3 text-sm"
        >
          <p>
            Similar transaction already exists (same type, amount and date):{" "}
            {held.similar
              .map(
                (r) => `#${r.id} ${r.category}${r.note ? ` “${r.note}”` : ""}`,
              )
              .join(", ")}
            . If this is another one, add it anyway.
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={add.isPending}
              onClick={() => send({ ...held.body, confirmSimilar: true })}
            >
              Add anyway
            </Button>
            <Button size="sm" variant="outline" onClick={() => setHeld(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      <form
        noValidate
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          form.handleSubmit();
        }}
      >
        <form.AppField
          name="type"
          listeners={{
            onChange: ({ value }) =>
              form.setFieldValue(
                "categoryId",
                String(data.categories.find((c) => c.type === value)?.id ?? ""),
              ),
          }}
        >
          {(f) => <f.SelectField label="Type" options={TYPES} />}
        </form.AppField>
        <form.AppField name="amount" validators={{ onSubmit: zAmountInput() }}>
          {(f) => (
            <f.AmountField
              label="Amount in rupees"
              placeholder="120.50"
              inputClassName="h-11 md:h-9"
            />
          )}
        </form.AppField>
        <form.Subscribe selector={(s) => s.values.type}>
          {(type) => (
            <form.AppField name="categoryId">
              {(f) => (
                <f.SelectField
                  label="Category"
                  options={choices(
                    data.categories.filter((c) => c.type === type),
                  )}
                />
              )}
            </form.AppField>
          )}
        </form.Subscribe>
        <form.AppField name="accountId">
          {(f) => (
            <f.SelectField
              label="Payment method"
              options={choices(data.accounts)}
            />
          )}
        </form.AppField>
        <form.AppField name="date" validators={{ onSubmit: zDateInput }}>
          {(f) => <f.DateField label="Date" />}
        </form.AppField>
        <form.AppField name="note" validators={{ onSubmit: zNoteInput(500) }}>
          {(f) => (
            <f.TextField label="Note (optional)" inputClassName="md:h-9" />
          )}
        </form.AppField>
        <form.AppForm>
          <form.SubmitButton className="sm:col-span-2" pending="Adding…">
            Add transaction
          </form.SubmitButton>
        </form.AppForm>
      </form>
    </SectionCard>
  );
}

export function AddCategory() {
  const add = useAgentAddCategory();
  const form = useAppForm({
    defaultValues: { name: "", type: "debit" as TxnType },
    onSubmit: async ({ value, formApi }) => {
      try {
        const c = await add.mutateAsync(value);
        savedToast(`Added category ${c?.name}`);
        formApi.reset();
      } catch (e) {
        onError(e as Error);
      }
    },
  });
  return (
    <SectionCard title="Add a category">
      <form
        noValidate
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          form.handleSubmit();
        }}
      >
        <form.AppField name="name" validators={{ onSubmit: zCategoryName }}>
          {(f) => <f.TextField label="Category name" inputClassName="md:h-9" />}
        </form.AppField>
        <form.AppField name="type">
          {(f) => <f.SelectField label="Used for" options={TYPES} />}
        </form.AppField>
        <form.AppForm>
          <form.SubmitButton
            className="sm:col-span-2"
            variant="outline"
            pending="Adding…"
          >
            Add category
          </form.SubmitButton>
        </form.AppForm>
      </form>
    </SectionCard>
  );
}
