import { History, Trash2 } from "lucide-react";

import { zTxnDate, zTxnNote } from "@/_definitions/transaction.z";
import { CategoryIcon } from "@/components/common/category-icon";
import { CollapsibleGrid } from "@/components/common/collapsible-grid";
import { ScanButton } from "@/components/scan/scan-button";
import { AttachmentsField } from "@/components/transactions/attachments-field";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { SplitThisOffer } from "./split-this-offer";
import { TxnAmount } from "./txn-amount";
import { type Props, useTransactionForm } from "./use-transaction-form";

export function TransactionForm(props: Props) {
  const { editing, close } = props;
  const {
    defaultAccount,
    defaultBook,
    scope,
    online,
    start,
    form,
    date,
    ready,
    isCredit,
    cats,
    today,
    yesterday,
    startOver,
    onDelete,
  } = useTransactionForm(props);

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      {start.restored && (
        <div className="flex items-center gap-2 rounded-xl bg-muted px-3 py-2 text-sm">
          <History className="size-4 shrink-0 text-primary" />
          <span className="min-w-0 flex-1 text-muted-foreground">
            Picked up where you left off.
          </span>
          <button
            type="button"
            className="shrink-0 font-medium text-primary"
            onClick={startOver}
          >
            Start over
          </button>
        </div>
      )}
      {!editing && !start.restored && (
        <form.Subscribe selector={(s) => !s.values.amount}>
          {(empty) => empty && <ScanButton variant="tile" onOpen={close} />}
        </form.Subscribe>
      )}
      {editing && editing.type === "debit" && (
        <SplitThisOffer editing={editing} close={close} />
      )}

      <form.AppField
        name="type"
        listeners={{
          onChange: () => form.setFieldValue("categoryId", null),
        }}
      >
        {(f) => (
          <f.SegmentedField
            legend="Type"
            options={
              [
                { value: "debit", label: "Expense (Debit)" },
                { value: "credit", label: "Income (Credit)" },
              ] as const
            }
          />
        )}
      </form.AppField>

      <TxnAmount form={form} autoFocus={!editing} />

      <form.Field name="categoryId">
        {(f) => (
          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm leading-none font-medium">
              Category
            </legend>
            <CollapsibleGrid
              variant="tile"
              selectedIndex={cats.findIndex((c) => c.id === f.state.value)}
              className="grid-cols-4 gap-2 sm:grid-cols-5"
            >
              {cats.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={f.state.value === c.id}
                  onClick={() => f.handleChange(c.id)}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-xl border border-transparent p-2 text-center transition-all active:scale-95",
                    f.state.value === c.id
                      ? "border-ring bg-accent"
                      : "hover:bg-muted",
                  )}
                >
                  <CategoryIcon icon={c.icon} color={c.color} size="sm" />
                  <span className="line-clamp-2 text-[11px] leading-tight">
                    {c.name}
                  </span>
                </button>
              ))}
            </CollapsibleGrid>
          </fieldset>
        )}
      </form.Field>

      <form.AppField
        name="date"
        validators={{ onChange: zTxnDate, onBlur: zTxnDate }}
      >
        {(f) => (
          <f.DateField
            label="Date"
            className="space-y-2"
            max="2100-12-31"
            inputClassName="flex-1"
            presets={[
              { value: today, label: "Today" },
              { value: yesterday, label: "Yesterday" },
            ]}
          />
        )}
      </form.AppField>

      <form.AppField name="accountId">
        {(f) => (
          <f.AccountField
            label={isCredit ? "Received in" : "Paid via"}
            fallback={defaultAccount?.id}
          />
        )}
      </form.AppField>
      <form.AppField name="bookId">
        {(f) => <f.BookField fallback={scope.bookId ?? defaultBook?.id} />}
      </form.AppField>
      <form.AppField name="eventId">
        {(f) => <f.EventField date={date} />}
      </form.AppField>

      <form.AppField name="note" validators={{ onChange: zTxnNote }}>
        {(f) => (
          <f.TextField
            label="Note (optional)"
            className="space-y-2"
            maxLength={500}
            placeholder={
              isCredit ? "e.g. September salary" : "e.g. Vegetables from market"
            }
          />
        )}
      </form.AppField>

      <form.Field name="files">
        {(f) => (
          <AttachmentsField
            transactionId={
              editing && editing.id > 0 && online ? editing.id : undefined
            }
            pending={f.state.value}
            onPendingChange={f.handleChange}
          />
        )}
      </form.Field>

      <div className="flex gap-2 pt-1">
        {editing && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={onDelete}
            className="text-destructive"
            aria-label="Delete transaction"
          >
            <Trash2 />
          </Button>
        )}
        <form.AppForm>
          <form.SubmitButton
            size="lg"
            className="flex-1"
            disabled={!ready}
            pending="Saving…"
          >
            {editing
              ? "Save changes"
              : `Add ${isCredit ? "income" : "expense"}`}
          </form.SubmitButton>
        </form.AppForm>
      </div>
    </form>
  );
}
