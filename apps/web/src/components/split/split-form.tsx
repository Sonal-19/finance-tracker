import { CURRENCY_SYMBOL } from "$/lib/utils/currency";
import { useSelector } from "@tanstack/react-form";
import { History, Trash2 } from "lucide-react";
import { useRef, useState } from "react";

import { inputToAmount } from "@/_definitions/form-fields.z";
import {
  blankSplit,
  keyOf,
  type SplitFormValues,
  splitProblem,
  splitValuesOf,
  toSplitPayload,
  zSplitDate,
  zSplitDescription,
  zSplitNote,
  zSplitTotal,
} from "@/_definitions/split.z";
import { confirm } from "@/components/common/confirm-dialog";
import { PageLoader } from "@/components/common/states";
import { useAppForm } from "@/components/forms/app-form";
import { Button } from "@/components/ui/button";
import { useActiveAccounts, useActiveEvent } from "@/hooks/use-accounts";
import { useActiveBooks, useBookScope } from "@/hooks/use-books";
import {
  useDeleteSplit,
  useSaveSplit,
  useSplit,
  useSplitGroups,
} from "@/hooks/use-splits";
import { fromAmount, ymd } from "@/lib/format";
import { getDraft, useDraftStore } from "@/stores/draft-store";
import type { SplitPrefill } from "@/stores/split-sheet-store";

import {
  SplitGroupPicker,
  SplitPaidBy,
  SplitParticipants,
} from "./split-people";
import { SplitOwnShare, SplitShareRows, SplitSummary } from "./split-shares";

type Props = {
  editId: number | null;
  prefill: SplitPrefill;
  close: () => void;
  /** Remount with fresh values ("Start over"). */
  restart: () => void;
};

/** The add / edit split form (lazy: the sheet around it is in the shell).
 * An edit waits for the split to load before it starts. */
export function SplitForm(props: Props) {
  const editing = useSplit(props.editId);
  if (props.editId && !editing.data) return <PageLoader />;
  return <SplitFormBody {...props} saved={editing.data ?? null} />;
}

function SplitFormBody({
  editId,
  prefill,
  close,
  restart,
  saved,
}: Props & { saved: ReturnType<typeof useSplit>["data"] | null }) {
  const { data: groups = [] } = useSplitGroups();
  const { defaultAccount } = useActiveAccounts();
  const activeEvent = useActiveEvent();
  const { defaultBook } = useActiveBooks();
  const scope = useBookScope();
  const save = useSaveSplit();
  const del = useDeleteSplit();
  const putDraft = useDraftStore((s) => s.put);
  const clearDraft = useDraftStore((s) => s.clear);

  // The form writes through to the draft store: closing by accident keeps it.
  const draftKey = editId ? `split:${editId}` : "split:new";
  const base = saved ? String(saved.updatedAt) : undefined;

  // Where this opening starts: an unsaved draft, the saved split, or new.
  const [start] = useState(() => {
    const draft = getDraft<SplitFormValues>(draftKey);
    if (saved) {
      const values = splitValuesOf(saved);
      if (draft && draft.base === base)
        return {
          values: draft.value,
          restored: JSON.stringify(draft.value) !== JSON.stringify(values),
        };
      return { values, restored: false };
    }
    const fromPage =
      prefill.groupId || prefill.personId || prefill.fromTransaction;
    if (
      !fromPage &&
      draft &&
      (draft.value.description.trim() || draft.value.total)
    )
      return { values: draft.value, restored: true };
    const f = blankSplit();
    f.eventId = activeEvent?.id ?? null;
    f.bookId = scope.bookId ?? null;
    if (prefill.groupId) {
      const g = groups.find((x) => x.id === prefill.groupId);
      f.groupId = prefill.groupId;
      if (g) f.selected = ["me", ...g.members.map((m) => keyOf(m.id))];
    }
    if (prefill.personId) f.selected = ["me", keyOf(prefill.personId)];
    if (prefill.fromTransaction) {
      const t = prefill.fromTransaction;
      f.total = String(fromAmount(t.amount));
      f.date = ymd(t.date);
      f.categoryId = t.categoryId;
      f.description = t.note || t.categoryName;
      f.accountId = t.accountId;
      f.eventId = t.eventId;
      f.bookId = t.bookId;
    }
    return { values: f, restored: false };
  });
  /** Saved or deleted: late listener calls must not bring the draft back. */
  const done = useRef(false);

  const form = useAppForm({
    defaultValues: start.values,
    listeners: {
      onChange: ({ formApi }) => {
        if (!done.current)
          putDraft(draftKey, { value: formApi.state.values, files: [], base });
      },
    },
    onSubmit: async ({ value }) => {
      if (splitProblem(value)) return;
      try {
        await save.mutateAsync({
          id: editId ?? undefined,
          ...toSplitPayload(value, prefill.fromTransaction?.id),
        });
      } catch {
        return; // the mutation's onError already told the user
      }
      done.current = true;
      clearDraft(draftKey);
      close();
    },
  });

  const [meIn, recordExpense, payer, date] = useSelector(
    form.store,
    (s) =>
      [
        s.values.selected.includes("me"),
        s.values.recordExpense,
        s.values.paidBy,
        s.values.date,
      ] as const,
  );

  const onDelete = async () => {
    if (!editId) return;
    const ok = await confirm({
      title: "Delete this split?",
      description:
        "Balances will be recalculated and your share is removed from your expenses.",
      confirmText: "Delete",
      destructive: true,
    });
    if (ok)
      del.mutate(editId, {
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
            onClick={() => {
              done.current = true;
              clearDraft(draftKey);
              restart();
            }}
          >
            Start over
          </button>
        </div>
      )}
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <form.AppField
          name="description"
          validators={{
            onChange: zSplitDescription,
            onBlur: zSplitDescription,
          }}
        >
          {(f) => (
            <f.TextField
              label="What was it for?"
              maxLength={120}
              placeholder="Hotel in Goa, dinner, cab…"
            />
          )}
        </form.AppField>
        <form.AppField
          name="date"
          validators={{ onChange: zSplitDate, onBlur: zSplitDate }}
        >
          {(f) => <f.DateField label="Date" inputClassName="w-40" />}
        </form.AppField>
      </div>

      <form.AppField
        name="total"
        validators={{ onChange: zSplitTotal, onBlur: zSplitTotal }}
      >
        {(f) => (
          <f.BigAmountField
            label="Total amount"
            placeholder="Total bill"
            className="border-expense/30"
            inputClassName="text-3xl placeholder:text-lg placeholder:font-medium placeholder:text-muted-foreground/50"
            prefix={
              <span className="text-3xl font-bold text-expense">
                {CURRENCY_SYMBOL}
              </span>
            }
          />
        )}
      </form.AppField>

      <SplitGroupPicker form={form} />
      <SplitParticipants form={form} pinnedId={prefill.personId} />
      <SplitPaidBy form={form} />
      <SplitShareRows form={form} />
      <SplitOwnShare form={form} />
      <SplitSummary form={form} />

      {meIn && recordExpense && (
        <>
          <form.AppField name="accountId">
            {(f) => (
              <f.AccountField
                label={payer === "me" ? "You paid from" : "Your share is from"}
                fallback={defaultAccount?.id}
              />
            )}
          </form.AppField>
          <form.AppField name="bookId">
            {(f) => <f.BookField fallback={defaultBook?.id} />}
          </form.AppField>
        </>
      )}
      <form.AppField name="eventId">
        {(f) => <f.EventField date={date} />}
      </form.AppField>

      <form.AppField name="note" validators={{ onChange: zSplitNote }}>
        {(f) => <f.TextField label="Note (optional)" maxLength={500} />}
      </form.AppField>

      <div className="flex gap-2">
        {editId && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={onDelete}
            className="text-destructive"
            aria-label="Delete split"
          >
            <Trash2 />
          </Button>
        )}
        <form.Subscribe
          selector={(s) => ({
            problem: splitProblem(s.values),
            hasTotal: inputToAmount(s.values.total) > 0,
          })}
        >
          {({ problem, hasTotal }) => (
            <form.AppForm>
              <form.SubmitButton
                size="lg"
                className="flex-1"
                disabled={!!problem}
                pending="Saving…"
              >
                {problem && hasTotal ? problem : "Save split"}
              </form.SubmitButton>
            </form.AppForm>
          )}
        </form.Subscribe>
      </div>
    </form>
  );
}
