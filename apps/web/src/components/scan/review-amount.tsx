import type { ReceiptScan } from "@/hooks/use-receipt-scan";
import { formatAmount, fromAmount, toAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

import type { FieldRefs } from "./reveal-targets";
import { type ScanForm, SYMBOL } from "./scan-form";
import type { ReviewCardState } from "./use-review-card";

export function ReviewAmount({
  set,
  shown,
  form,
  refs,
  scan,
}: Pick<ReviewCardState, "set"> &
  Pick<
    {
      form: ScanForm;
      setForm: (f: (prev: ScanForm | null) => ScanForm | null) => void;
      scan: ReceiptScan | null;
      refs: FieldRefs;
      shown: (key: string) => boolean;
      valid: boolean;
      amount: number;
      saving: boolean;
      onSave: () => void;
      onMore: () => void;
      onReset: () => void;
    },
    "shown" | "form" | "refs" | "scan"
  >) {
  return (
    <div
      className={cn("scan-field space-y-2", shown("amount") && "scan-landed")}
    >
      <div
        className={cn(
          "flex items-center gap-2 rounded-2xl border-2 px-4 py-1.5 focus-within:border-ring",
          form.type === "credit" ? "border-income/30" : "border-expense/30",
        )}
      >
        <span
          className={cn(
            "text-3xl font-bold",
            form.type === "credit" ? "text-income" : "text-expense",
          )}
        >
          {SYMBOL[form.currency]}
        </span>
        <input
          ref={refs.amount}
          aria-label={`Amount in ${form.currency}`}
          inputMode="decimal"
          placeholder="0"
          className="tabular min-w-0 flex-1 bg-transparent py-1 text-4xl font-bold outline-none placeholder:text-muted-foreground/40"
          value={form.amount}
          onChange={(e) => {
            const v = e.target.value.replace(/[^\d.]/g, "");
            if (/^\d{0,10}(\.\d{0,2})?$/.test(v)) set("amount", v);
          }}
        />
        {form.currency === "USD" && (
          <span className="rounded-md bg-muted px-2 py-1 text-xs font-semibold">
            USD
          </span>
        )}
      </div>
      {scan && scan.candidates.length > 1 && (
        <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
          {scan.candidates.map((c) => {
            const active = toAmount(Number(form.amount)) === c.amount;
            return (
              <button
                key={`${c.amount}-${c.label}`}
                type="button"
                onClick={() => set("amount", String(fromAmount(c.amount)))}
                className={cn(
                  "shrink-0 rounded-full border px-3 py-1 text-xs transition-colors",
                  active
                    ? "border-primary bg-accent font-semibold"
                    : "hover:bg-muted",
                )}
              >
                {c.label ? `${c.label} · ` : ""}
                <span className="tabular">
                  {form.currency === "USD"
                    ? `$${(c.amount / 100).toFixed(2)}`
                    : formatAmount(c.amount)}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {!scan?.amount && (
        <p className="text-xs text-muted-foreground">
          Couldn't spot the total. Type it in.
        </p>
      )}
    </div>
  );
}
