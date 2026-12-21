import { CURRENCY_SYMBOL } from "$/lib/utils/currency";
import { useSelector } from "@tanstack/react-form";
import { ArrowDown } from "lucide-react";
import { useState } from "react";

import {
  isTransferReady,
  toTransferPayload,
  type TransferFormValues,
  zTransferAmount,
  zTransferDate,
  zTransferNote,
} from "@/_definitions/account.z";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { useAppForm } from "@/components/forms/app-form";
import { useActiveAccounts, useAddTransfer } from "@/hooks/use-accounts";
import { todayStr } from "@/lib/format";

/** Move money between two accounts (ATM withdrawal, paying a card bill…). */
export function TransferSheet({
  open,
  fromId,
  onClose,
}: {
  open: boolean;
  fromId?: number;
  onClose: () => void;
}) {
  // A fresh form per opening (animated closes keep the old one mounted).
  const [session, setSession] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setSession((s) => s + 1);
  }
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Transfer between payment methods"
      description="Not income or expense — just moves money, e.g. ATM withdrawal or paying the card bill."
    >
      <TransferForm key={session} fromId={fromId} onClose={onClose} />
    </ResponsiveSheet>
  );
}

function TransferForm({
  fromId,
  onClose,
}: {
  fromId?: number;
  onClose: () => void;
}) {
  const add = useAddTransfer();
  const { list, defaultAccount } = useActiveAccounts();
  const from = fromId ?? defaultAccount?.id ?? null;
  const form = useAppForm({
    defaultValues: {
      fromAccountId: from,
      toAccountId: list.find((a) => a.id !== from)?.id ?? null,
      amount: "",
      date: todayStr(),
      note: "",
    } as TransferFormValues,
    onSubmit: async ({ value }) => {
      if (!isTransferReady(value)) return;
      try {
        await add.mutateAsync(toTransferPayload(value));
      } catch {
        return; // the mutation's onError already told the user
      }
      onClose();
    },
  });
  const fromAccountId = useSelector(form.store, (s) => s.values.fromAccountId);
  const ready = useSelector(form.store, (s) => isTransferReady(s.values));

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <form.AppField
        name="fromAccountId"
        listeners={{
          // The same account can't be on both sides.
          onChange: ({ value }) => {
            if (value === form.getFieldValue("toAccountId"))
              form.setFieldValue("toAccountId", null);
          },
        }}
      >
        {(f) => <f.AccountField label="From" />}
      </form.AppField>
      <div className="flex justify-center text-muted-foreground">
        <ArrowDown className="size-5" />
      </div>
      <form.AppField name="toAccountId">
        {(f) => <f.AccountField label="To" exclude={fromAccountId} />}
      </form.AppField>
      <div className="grid grid-cols-2 gap-3">
        <form.AppField
          name="amount"
          validators={{ onChange: zTransferAmount, onBlur: zTransferAmount }}
        >
          {(f) => (
            <f.AmountField
              label={`Amount (${CURRENCY_SYMBOL})`}
              placeholder="5000"
            />
          )}
        </form.AppField>
        <form.AppField
          name="date"
          validators={{ onChange: zTransferDate, onBlur: zTransferDate }}
        >
          {(f) => <f.DateField label="Date" />}
        </form.AppField>
      </div>
      <form.AppField name="note" validators={{ onChange: zTransferNote }}>
        {(f) => (
          <f.TextField
            label="Note (optional)"
            maxLength={200}
            placeholder="ATM withdrawal"
          />
        )}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton
          size="lg"
          className="w-full"
          disabled={!ready}
          pending="Moving…"
        >
          Transfer
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}
