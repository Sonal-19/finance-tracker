import { ChevronDown, ListChecks } from "lucide-react";

import type { ReceiptScan } from "@/hooks/use-receipt-scan";
import { formatAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

import type { FieldRefs } from "./reveal-targets";
import type { ScanForm } from "./scan-form";
import type { ReviewCardState } from "./use-review-card";

export function ReviewItems({
  setShowItems,
  showItems,
  scan,
  form,
}: Pick<ReviewCardState, "setShowItems" | "showItems"> &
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
    "scan" | "form"
  >) {
  return (
    <>
      {scan && scan.items.length > 0 && (
        <div className="rounded-xl border">
          <button
            type="button"
            className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm"
            onClick={() => setShowItems((s) => !s)}
            aria-expanded={showItems}
          >
            <ListChecks className="size-4 text-primary" />
            <span className="flex-1 font-medium">
              {scan.items.length} item
              {scan.items.length === 1 ? "" : "s"} on the bill
            </span>
            <ChevronDown
              className={cn(
                "size-4 transition-transform",
                showItems && "rotate-180",
              )}
            />
          </button>
          {showItems && (
            <ul className="space-y-1 border-t px-3 py-2 text-sm">
              {scan.items.map((it, k) => (
                <li key={k} className="flex gap-2">
                  <span className="min-w-0 flex-1 truncate">
                    {it.qty && it.qty > 1 ? `${it.qty} × ` : ""}
                    {it.name}
                  </span>
                  {it.amount !== null && (
                    <span className="tabular text-muted-foreground">
                      {form.currency === "USD"
                        ? `$${(it.amount / 100).toFixed(2)}`
                        : formatAmount(it.amount)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}
