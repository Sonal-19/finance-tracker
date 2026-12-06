import { useSelector } from "@tanstack/react-form";
import { useState } from "react";
import {
  isSettleReady,
  type SettleFormValues,
  toSettlementPayload,
  zSettleAmount,
  zSettleDate,
  zSettleNote,
} from "@/_definitions/settlement.z";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { useAppForm } from "@/components/forms/app-form";
import { useAddSettlement } from "@/hooks/use-splits";
import { formatAmount, fromAmount, todayStr } from "@/lib/format";
import { CURRENCY_SYMBOL } from "$/lib/utils/currency";

export type SettleTarget = {
  personId: number;
  name: string;
  /** Current net balance: > 0 they owe you, < 0 you owe them. */
  net: number;
  groupId?: number | null;
};

/** Record money received from / paid to someone (full or partial). */
export function SettleSheet({
  value,
  onClose,
}: {
  value: SettleTarget | null;
  onClose: () => void;
}) {
  // The last target stays on screen while the sheet animates closed; each
  // new target gets a fresh form.
  const [shown, setShown] = useState(value);
  const [session, setSession] = useState(0);
  if (value && value !== shown) {
    setShown(value);
    setSession((s) => s + 1);
  }
  const first = shown?.name.split(" ")[0] ?? "";

  return (
    <ResponsiveSheet
      open={!!value}
      onOpenChange={(o) => !o && onClose()}
      title={`Settle up with ${first}`}
      description={
        shown && Math.abs(shown.net) > 0.005
          ? shown.net > 0
            ? `${first} owes you ${formatAmount(shown.net)}`
            : `You owe ${first} ${formatAmount(-shown.net)}`
          : "You're all settled up"
      }
    >
      {shown && (
        <SettleForm
          key={session}
          target={shown}
          first={first}
          onClose={onClose}
        />
      )}
    </ResponsiveSheet>
  );
}

function SettleForm({
  target,
  first,
  onClose,
}: {
  target: SettleTarget;
  first: string;
  onClose: () => void;
}) {
  const add = useAddSettlement();
  const form = useAppForm({
    defaultValues: {
      direction: target.net < 0 ? "paid" : "received",
      amount:
        Math.abs(target.net) > 0
          ? String(fromAmount(Math.abs(target.net)))
          : "",
      date: todayStr(),
      note: "",
    } as SettleFormValues,
    onSubmit: async ({ value }) => {
      try {
        await add.mutateAsync(toSettlementPayload(value, target));
      } catch {
        return; // the mutation's onError already told the user
      }
      onClose();
    },
  });
  const ready = useSelector(form.store, (s) => isSettleReady(s.values));

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <form.AppField name="direction">
        {(f) => (
          <f.SegmentedField
            legend="Direction"
            options={
              [
                { value: "received", label: `${first} paid me` },
                { value: "paid", label: `I paid ${first}` },
              ] as const
            }
          />
        )}
      </form.AppField>
      <form.AppField
        name="amount"
        validators={{ onChange: zSettleAmount, onBlur: zSettleAmount }}
      >
        {(f) => (
          <f.AmountField
            label={`Amount (${CURRENCY_SYMBOL})`}
            hint="Partial payments are fine."
            inputClassName="text-lg font-semibold"
          />
        )}
      </form.AppField>
      <form.AppField
        name="date"
        validators={{ onChange: zSettleDate, onBlur: zSettleDate }}
      >
        {(f) => <f.DateField label="Date" />}
      </form.AppField>
      <form.AppField name="note" validators={{ onChange: zSettleNote }}>
        {(f) => (
          <f.TextField
            label="Note (optional)"
            maxLength={200}
            placeholder="e.g. GPay"
          />
        )}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton
          size="lg"
          className="w-full"
          disabled={!ready}
          pending="Recording…"
        >
          Record payment
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
