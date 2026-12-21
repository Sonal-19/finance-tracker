import { CURRENCY_SYMBOL } from "$/lib/utils/currency";
import { formOptions, useSelector } from "@tanstack/react-form";
import { ArrowRightLeft, Pencil } from "lucide-react";
import { useState } from "react";

import { inputToAmount } from "@/_definitions/form-fields.z";
import { zFxRate, zTxnAmount } from "@/_definitions/transaction.z";
import { withForm } from "@/components/forms/app-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type Currency, useFxRate } from "@/hooks/use-transactions";
import { formatAmount, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";

import type { TxnSheetValues } from "./transaction-form";

export const txnFormOptions = formOptions({
  defaultValues: {} as TxnSheetValues,
});

const SYMBOL: Record<Currency, string> = { INR: CURRENCY_SYMBOL, USD: "$" };

/** The big amount box, its INR/USD toggle and, for dollars, what it's
 * saved as in rupees with an editable rate. */
export const TxnAmount = withForm({
  ...txnFormOptions,
  props: { autoFocus: false },
  render: function Render({ form, autoFocus }) {
    const [type, currency, date] = useSelector(
      form.store,
      (s) => [s.values.type, s.values.currency, s.values.date] as const,
    );
    const isCredit = type === "credit";
    const [editingRate, setEditingRate] = useState(false);
    const fx = useFxRate(currency, date);

    return (
      <div className="space-y-2">
        <form.AppField
          name="amount"
          validators={{ onChange: zTxnAmount, onBlur: zTxnAmount }}
        >
          {(f) => (
            <f.BigAmountField
              label={`Amount in ${currency}`}
              autoFocus={autoFocus}
              className={isCredit ? "border-income/30" : "border-expense/30"}
              inputClassName="text-4xl placeholder:text-muted-foreground/40"
              prefix={
                <span
                  className={cn(
                    "text-3xl font-bold",
                    isCredit ? "text-income" : "text-expense",
                  )}
                >
                  {SYMBOL[currency]}
                </span>
              }
              end={
                <fieldset className="flex shrink-0 rounded-lg bg-muted p-0.5 text-sm font-semibold">
                  <legend className="sr-only">Currency</legend>
                  {(["INR", "USD"] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={currency === c}
                      onClick={() => {
                        // The rate first, so the draft written on the
                        // currency change already has it cleared.
                        form.setFieldValue("fxRate", "", {
                          dontRunListeners: true,
                        });
                        form.setFieldValue("currency", c);
                        setEditingRate(false);
                      }}
                      className={cn(
                        "rounded-md px-2.5 py-1.5 text-muted-foreground transition-colors",
                        currency === c && "bg-card text-foreground shadow-sm",
                      )}
                    >
                      {SYMBOL[c]} {c}
                    </button>
                  ))}
                </fieldset>
              }
            />
          )}
        </form.AppField>

        {currency !== "INR" && (
          <div className="rounded-xl bg-muted/60 px-3 py-2.5 text-sm">
            <form.Subscribe
              selector={(s) => ({
                amount: inputToAmount(s.values.amount),
                manual: Number(s.values.fxRate),
              })}
            >
              {({ amount, manual }) => {
                const rate = manual > 0 ? manual : fx.data?.rate;
                return (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-muted-foreground">
                        <ArrowRightLeft className="size-4" /> Saved as
                      </span>
                      <span className="tabular text-base font-bold">
                        {rate && amount > 0
                          ? formatAmount(Math.round(amount * rate))
                          : `${CURRENCY_SYMBOL}—`}
                      </span>
                    </div>
                    {!editingRate && (
                      <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span className="tabular">
                          {fx.isLoading && !manual
                            ? "Fetching exchange rate…"
                            : fx.isError && !manual
                              ? "Couldn't fetch the rate, enter it manually"
                              : manual > 0
                                ? `1 USD = ${CURRENCY_SYMBOL}${manual} (your rate)`
                                : fx.data
                                  ? `1 USD = ${CURRENCY_SYMBOL}${fx.data.rate.toFixed(2)} · ${
                                      fx.data.source === "fallback"
                                        ? "offline estimate"
                                        : `rate of ${shortDate(fx.data.date)}`
                                    }`
                                  : ""}
                        </span>
                        <button
                          type="button"
                          className="flex shrink-0 items-center gap-1 font-medium text-primary"
                          onClick={() => setEditingRate(true)}
                        >
                          <Pencil className="size-3" /> Edit rate
                        </button>
                      </div>
                    )}
                  </>
                );
              }}
            </form.Subscribe>
            {editingRate && (
              <form.Field name="fxRate" validators={{ onChange: zFxRate }}>
                {(f) => (
                  <div className="mt-2 flex items-center gap-2">
                    <span className="shrink-0 text-muted-foreground">
                      1 USD = {CURRENCY_SYMBOL}
                    </span>
                    <Input
                      aria-label="Exchange rate"
                      aria-invalid={!f.state.meta.isValid}
                      inputMode="decimal"
                      autoFocus
                      name={f.name}
                      value={f.state.value}
                      placeholder={fx.data ? String(fx.data.rate) : ""}
                      onChange={(e) =>
                        f.handleChange(e.target.value.replace(/[^\d.]/g, ""))
                      }
                      onBlur={f.handleBlur}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        f.handleChange("");
                        setEditingRate(false);
                      }}
                    >
                      Use market
                    </Button>
                  </div>
                )}
              </form.Field>
            )}
          </div>
        )}
      </div>
    );
  },
});
