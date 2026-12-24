import { CURRENCY_SYMBOL } from "$/lib/utils/currency";
import { History, Trash2 } from "lucide-react";

import { inputToAmount } from "@/_definitions/form-fields.z";
import {
  splitProblem,
  zSplitDate,
  zSplitDescription,
  zSplitNote,
  zSplitTotal,
} from "@/_definitions/split.z";
import { PageLoader } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { useSplit } from "@/hooks/use-splits";

import {
  SplitGroupPicker,
  SplitPaidBy,
  SplitParticipants,
} from "./split-people";
import { SplitOwnShare, SplitShareRows, SplitSummary } from "./split-shares";
import { type Props, useSplitForm } from "./use-split-form";

export function SplitForm(props: Props) {
  const editing = useSplit(props.editId);
  if (props.editId && !editing.data) return <PageLoader />;
  return <SplitFormBody {...props} saved={editing.data ?? null} />;
}

function SplitFormBody(
  props: Props & { saved: ReturnType<typeof useSplit>["data"] | null },
) {
  const { editId, prefill, restart } = props;
  const {
    defaultAccount,
    defaultBook,
    clearDraft,
    draftKey,
    start,
    done,
    form,
    meIn,
    recordExpense,
    payer,
    date,
    onDelete,
  } = useSplitForm(props);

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
