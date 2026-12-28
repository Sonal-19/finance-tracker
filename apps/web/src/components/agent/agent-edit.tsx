import type { TxnType } from "$/db/schema/enums";

import {
  inputToAmount,
  toNote,
  zAmountInput,
  zDateInput,
  zNoteInput,
} from "@/_definitions/form-fields.z";
import { useAppForm } from "@/components/forms/app-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  type AgentOverview,
  type AgentTxn,
  useAgentUpdateTxn,
} from "@/hooks/use-agent-session";
import { onError, savedToast } from "@/lib/mutation-feedback";

const choices = (rows: { id: number; name: string }[]) =>
  rows.map((r) => ({ value: String(r.id), label: r.name }));

export function EditTransaction({
  txn,
  data,
  onClose,
}: {
  txn: AgentTxn;
  data: AgentOverview;
  onClose: () => void;
}) {
  const update = useAgentUpdateTxn();
  const form = useAppForm({
    defaultValues: {
      amount: String(txn.amount / 100),
      categoryId: String(txn.category.id),
      accountId: String(txn.account.id),
      date: txn.date,
      note: txn.note ?? "",
    },
    onSubmit: async ({ value }) => {
      try {
        await update.mutateAsync({
          id: txn.id,
          // Only a changed amount is sent: a foreign-currency entry keeps its original amount otherwise.
          ...(inputToAmount(value.amount) !== txn.amount && {
            amount: inputToAmount(value.amount),
          }),
          categoryId: Number(value.categoryId),
          accountId: Number(value.accountId),
          date: value.date,
          note: toNote(value.note),
          baseUpdatedAt: String(txn.updatedAt),
        });
        savedToast(`Changed transaction ${txn.id}`);
        onClose();
      } catch (e) {
        onError(e as Error);
      }
    },
  });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit transaction {txn.id}</DialogTitle>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            form.handleSubmit();
          }}
        >
          <form.AppField
            name="amount"
            validators={{ onSubmit: zAmountInput() }}
          >
            {(f) => <f.AmountField label="Amount in rupees" />}
          </form.AppField>
          <form.AppField name="categoryId">
            {(f) => (
              <f.SelectField
                label="Category"
                options={choices(
                  data.categories.filter(
                    (c) => c.type === (txn.type as TxnType),
                  ),
                )}
              />
            )}
          </form.AppField>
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
            {(f) => <f.TextField label="Note" inputClassName="md:h-9" />}
          </form.AppField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <form.AppForm>
              <form.SubmitButton pending="Saving…">Save</form.SubmitButton>
            </form.AppForm>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
