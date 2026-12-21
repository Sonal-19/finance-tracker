import { useSelector } from "@tanstack/react-form";
import { format, subDays } from "date-fns";
import { History, Trash2 } from "lucide-react";
import { useEffect, useRef } from "react";

import {
  isTxnReady,
  toTxnPayload,
  type TxnFormValues,
  zTxnDate,
  zTxnNote,
} from "@/_definitions/transaction.z";
import { CategoryIcon } from "@/components/common/category-icon";
import { CollapsibleGrid } from "@/components/common/collapsible-grid";
import { confirm } from "@/components/common/confirm-dialog";
import { useAppForm } from "@/components/forms/app-form";
import { ScanButton } from "@/components/scan/scan-button";
import { AttachmentsField } from "@/components/transactions/attachments-field";
import { Button } from "@/components/ui/button";
import { useActiveAccounts } from "@/hooks/use-accounts";
import { useActiveBooks, useBookScope } from "@/hooks/use-books";
import { useCategories } from "@/hooks/use-categories";
import {
  type Txn,
  type TxnType,
  useDeleteTransaction,
  useFxRate,
  useSaveTransaction,
} from "@/hooks/use-transactions";
import { todayStr } from "@/lib/format";
import { useOutbox } from "@/lib/offline/outbox";
import { cn } from "@/lib/utils";
import { useDraftStore } from "@/stores/draft-store";
import type { TxnPrefill } from "@/stores/txn-sheet-store";

import { SplitThisOffer } from "./split-this-offer";
import { TxnAmount } from "./txn-amount";
import { useTxnStart } from "./use-txn-start";

/** The form's values: the draft-shaped fields plus files picked but not
 * uploaded yet (kept beside the draft, in IndexedDB). */
export type TxnSheetValues = TxnFormValues & { files: File[] };

type Props = {
  editing: Txn | null;
  defaultType: TxnType;
  prefill: TxnPrefill;
  close: () => void;
  /** Remount with fresh values ("Start over"). */
  restart: () => void;
};

/**
 * The add / edit transaction form (lazy: the sheet around it is in the
 * shell). Mounted once per opening. While open the form owns the values and
 * writes every change through to the draft store, so closing the sheet by
 * accident (tap outside, swipe down, back) keeps what was typed.
 */
export function TransactionForm({
  editing,
  defaultType,
  prefill,
  close,
  restart,
}: Props) {
  const { data: categories = [] } = useCategories();
  const { defaultAccount } = useActiveAccounts();
  const { defaultBook } = useActiveBooks();
  const scope = useBookScope();
  const save = useSaveTransaction();
  const del = useDeleteTransaction();
  const online = useOutbox((s) => s.online);
  const putDraft = useDraftStore((s) => s.put);
  const clearDraft = useDraftStore((s) => s.clear);

  const draftKey = editing ? `txn:${editing.id}` : "txn:new";
  const base = editing ? String(editing.updatedAt) : undefined;

  const start = useTxnStart(editing, defaultType, prefill);
  /** Saved or deleted: late listener calls must not bring the draft back. */
  const done = useRef(false);

  const writeDraft = ({ files, ...value }: TxnSheetValues) => {
    if (!done.current) putDraft(draftKey, { value, files, base });
  };

  const form = useAppForm({
    defaultValues: { ...start.values, files: start.files } as TxnSheetValues,
    listeners: { onChange: ({ formApi }) => writeDraft(formApi.state.values) },
    onSubmit: async ({ value }) => {
      if (value.categoryId === null) return;
      try {
        await save.mutateAsync({
          id: editing?.id,
          files: value.files,
          ...toTxnPayload(
            { ...value, categoryId: value.categoryId },
            {
              accountId: defaultAccount?.id,
              bookId: scope.bookId ?? defaultBook?.id,
            },
          ),
        });
      } catch {
        return; // the mutation's onError already told the user
      }
      // Saved on this device; files follow once it reaches the server.
      done.current = true;
      clearDraft(draftKey);
      close();
    },
  });

  // A new entry is kept from the moment it opens, so a scanned receipt (its
  // amount and photo) survives an accidental close before any typing.
  useEffect(() => {
    if (start.fresh) writeDraft(form.state.values);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [type, currency, date] = useSelector(
    form.store,
    (s) => [s.values.type, s.values.currency, s.values.date] as const,
  );
  const fx = useFxRate(currency, date);
  const ready = useSelector(form.store, (s) =>
    isTxnReady(s.values, fx.data?.rate),
  );
  const isCredit = type === "credit";
  const cats = categories.filter((c) => c.type === type);
  const today = todayStr();
  const yesterday = format(subDays(new Date(), 1), "yyyy-MM-dd");

  const startOver = () => {
    done.current = true;
    clearDraft(draftKey);
    restart();
  };

  const onDelete = async () => {
    if (!editing) return;
    const ok = await confirm({
      title: "Delete this transaction?",
      description: "You can undo right after deleting.",
      confirmText: "Delete",
      destructive: true,
    });
    if (ok)
      del.mutate(editing.id, {
        onSuccess: () => {
          done.current = true;
          clearDraft(draftKey);
          close();
        },
      });
  };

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
          // Categories are per type: the old pick doesn't apply any more.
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
            // Offline (or a row not synced yet), files wait with the entry.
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
