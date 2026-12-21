import { CURRENCY_SYMBOL } from "$/lib/utils/currency";
import { useSelector } from "@tanstack/react-form";

import {
  isClaimReady,
  type PaymentClaimValues,
  type SettlementClaimValues,
  toPaymentClaimPayload,
  toSettlementClaimPayload,
  zClaimAmount,
  zClaimNote,
  zClaimReference,
  zPayerName,
} from "@/_definitions/public-share.z";
import { useAppForm } from "@/components/forms/app-form";
import { SubmitButton } from "@/components/forms/form-parts";
import { Button } from "@/components/ui/button";
import { useReportSettlement } from "@/hooks/use-person-shares";
import { useReportPayment } from "@/hooks/use-shares";

/*
 * The "I've paid" forms of the public pages. Lazy (see claim-card.tsx), so
 * a read-only visit never loads form code. Each gets the values it was
 * last closed with and hands them back on close, so Cancel keeps what was
 * typed; sending clears the reference (and note), as before.
 */

type FormProps<V> = {
  token: string;
  owner: string;
  initial: V;
  onClose: (values: V) => void;
};

const REFERENCE_HINT = "The UTR / transaction ID from your app.";

/** "I've paid" on a book link. */
export function PaymentClaimForm({
  token,
  owner,
  initial,
  onClose,
}: FormProps<PaymentClaimValues>) {
  const report = useReportPayment(token);
  const form = useAppForm({
    defaultValues: initial,
    onSubmit: async ({ value }) => {
      try {
        await report.mutateAsync(toPaymentClaimPayload(value));
      } catch {
        return; // onError already told them
      }
      onClose({ ...value, reference: "" });
    },
  });
  const ready = useSelector(form.store, (s) => isClaimReady(s.values));

  return (
    <form
      noValidate
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <h2 className="font-semibold">Tell {owner} you paid</h2>
      <form.AppField
        name="amount"
        validators={{ onBlur: zClaimAmount, onSubmit: zClaimAmount }}
      >
        {(f) => (
          <f.AmountField
            label={`Amount paid (${CURRENCY_SYMBOL})`}
            required
            placeholder="0"
          />
        )}
      </form.AppField>
      <div className="grid gap-3 sm:grid-cols-2">
        <form.AppField name="payerName" validators={{ onChange: zPayerName }}>
          {(f) => <f.TextField label="Your name (optional)" maxLength={60} />}
        </form.AppField>
        <form.AppField
          name="reference"
          validators={{ onChange: zClaimReference }}
        >
          {(f) => (
            <f.TextField
              label="UPI reference (optional)"
              hint={REFERENCE_HINT}
              maxLength={40}
            />
          )}
        </form.AppField>
      </div>
      <form.AppForm>
        <Actions ready={ready} onCancel={() => onClose(form.state.values)} />
      </form.AppForm>
    </form>
  );
}

/** "I've paid you back" on a person link. */
export function SettlementClaimForm({
  token,
  owner,
  initial,
  onClose,
}: FormProps<SettlementClaimValues>) {
  const report = useReportSettlement(token);
  const form = useAppForm({
    defaultValues: initial,
    onSubmit: async ({ value }) => {
      try {
        await report.mutateAsync(toSettlementClaimPayload(value));
      } catch {
        return; // onError already told them
      }
      onClose({ ...value, reference: "", note: "" });
    },
  });
  const ready = useSelector(form.store, (s) => isClaimReady(s.values));

  return (
    <form
      noValidate
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <h2 className="font-semibold">Tell {owner} you paid</h2>
      <form.AppField
        name="amount"
        validators={{ onBlur: zClaimAmount, onSubmit: zClaimAmount }}
      >
        {(f) => (
          <f.AmountField
            label={`Amount paid (${CURRENCY_SYMBOL})`}
            required
            placeholder="0"
          />
        )}
      </form.AppField>
      <div className="grid gap-3 sm:grid-cols-2">
        <form.AppField
          name="reference"
          validators={{ onChange: zClaimReference }}
        >
          {(f) => (
            <f.TextField
              label="UPI reference (optional)"
              hint={REFERENCE_HINT}
              maxLength={40}
            />
          )}
        </form.AppField>
        <form.AppField name="note" validators={{ onChange: zClaimNote }}>
          {(f) => (
            <f.TextField
              label="Note (optional)"
              maxLength={120}
              placeholder="e.g. paid in cash"
            />
          )}
        </form.AppField>
      </div>
      <form.AppForm>
        <Actions ready={ready} onCancel={() => onClose(form.state.values)} />
      </form.AppForm>
    </form>
  );
}

/** Cancel + Send; inside the form's `AppForm`. */
function Actions({
  ready,
  onCancel,
}: {
  ready: boolean;
  onCancel: () => void;
}) {
  return (
    <div className="flex gap-2">
      <Button type="button" variant="outline" onClick={onCancel}>
        Cancel
      </Button>
      <SubmitButton className="flex-1" disabled={!ready} pending="Sending…">
        Send
      </SubmitButton>
    </div>
  );
}
