import { CircleCheck, Clock, Loader2 } from "lucide-react";
import { lazy, type ReactNode, Suspense, useState } from "react";

import type {
  PaymentClaimValues,
  SettlementClaimValues,
} from "@/_definitions/public-share.z";
import { Button } from "@/components/ui/button";
import { formatAmount, fromAmount } from "@/lib/format";

const loadForms = () => import("./claim-forms");
const PaymentClaimForm = lazy(() =>
  loadForms().then((m) => ({ default: m.PaymentClaimForm })),
);
const SettlementClaimForm = lazy(() =>
  loadForms().then((m) => ({ default: m.SettlementClaimForm })),
);

const dueText = (due: number | null) => (due ? String(fromAmount(due)) : "");

export function ReportPayment({
  token,
  ownerName,
  due,
  pending,
}: {
  token: string;
  ownerName: string;
  due: number | null;
  pending: { id: number; amount: number }[];
}) {
  const [values, setValues] = useState<PaymentClaimValues>(() => ({
    amount: dueText(due),
    payerName: "",
    reference: "",
  }));
  return (
    <ClaimCard
      owner={ownerName}
      pending={pending}
      blurb={`Already paid? Let ${ownerName} know. It shows as paid here once they confirm.`}
      form={(close) => (
        <PaymentClaimForm
          token={token}
          owner={ownerName}
          initial={values}
          onClose={(v) => {
            setValues(v);
            close();
          }}
        />
      )}
    />
  );
}

export function ReportSettlement({
  token,
  owner,
  due,
  pending,
}: {
  token: string;
  owner: string;
  due: number | null;
  pending: { id: number; amount: number }[];
}) {
  const [values, setValues] = useState<SettlementClaimValues>(() => ({
    amount: dueText(due),
    reference: "",
    note: "",
  }));
  return (
    <ClaimCard
      owner={owner}
      pending={pending}
      blurb={`Already paid? Let ${owner} know. The balance updates once they confirm.`}
      form={(close) => (
        <SettlementClaimForm
          token={token}
          owner={owner}
          initial={values}
          onClose={(v) => {
            setValues(v);
            close();
          }}
        />
      )}
    />
  );
}

function ClaimCard({
  owner,
  pending,
  blurb,
  form,
}: {
  owner: string;
  pending: { id: number; amount: number }[];
  blurb: string;
  form: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section className="space-y-3 rounded-3xl border bg-card p-5 print:hidden">
      {pending.map((c) => (
        <p
          key={c.id}
          className="flex items-center gap-2 rounded-xl bg-muted/60 px-3 py-2 text-sm"
        >
          <Clock className="size-4 shrink-0 text-muted-foreground" />
          <span>
            <b className="tabular">{formatAmount(c.amount)}</b> reported as paid
            · waiting for {owner} to confirm
          </span>
        </p>
      ))}
      {open ? (
        <Suspense
          fallback={
            <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
          }
        >
          {form(() => setOpen(false))}
        </Suspense>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-1 text-sm text-muted-foreground">
            {blurb}
          </p>
          <Button
            variant="outline"
            onPointerEnter={loadForms}
            onFocus={loadForms}
            onClick={() => setOpen(true)}
          >
            <CircleCheck /> I've paid
          </Button>
        </div>
      )}
    </section>
  );
}
