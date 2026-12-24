import { Calculator } from "lucide-react";

import { formatAmount, toAmount } from "@/lib/format";

import type { WealthCalculatorState } from "./use-wealth-calculator";

export function WealthInputs({
  income,
  setIncome,
  savingsRate,
  formatCompactInr,
  monthlySavings,
  setSavingsRate,
  setYears,
  years,
  setCagr,
  cagr,
}: Pick<
  WealthCalculatorState,
  | "income"
  | "setIncome"
  | "savingsRate"
  | "formatCompactInr"
  | "monthlySavings"
  | "setSavingsRate"
  | "setYears"
  | "years"
  | "setCagr"
  | "cagr"
>) {
  return (
    <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
      <div>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3.5 py-1 text-xs font-bold text-primary">
            <Calculator className="size-3.5" /> Compound Wealth Engine
          </span>
        </div>

        <h3 className="mt-3 text-2xl sm:text-3xl font-black tracking-tight text-foreground">
          Turn Daily Leaks Into <br className="hidden sm:inline" />
          <span className="text-gradient-primary">Generational Capital</span>.
        </h3>
        <p className="mt-2 text-xs sm:text-sm text-muted-foreground">
          Tweak parameters to project compounding power on your monthly surplus.
        </p>
      </div>

      <div className="space-y-5 rounded-2xl border border-border/80 bg-muted/40 p-4 sm:p-5">
        <div>
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-foreground">Monthly In-Hand</span>
            <span className="font-mono text-sm text-primary font-black">
              {formatAmount(toAmount(income))}
            </span>
          </div>

          <input
            type="range"
            min={25000}
            max={300000}
            step={5000}
            value={income}
            onChange={(e) => setIncome(Number(e.target.value))}
            aria-label="Monthly in-hand income"
            className="mt-3 w-full accent-primary cursor-pointer h-2 rounded-lg bg-muted"
          />

          <div className="mt-2 flex flex-wrap gap-1.5">
            {[
              { label: "₹35K", val: 35000 },
              { label: "₹75K", val: 75000 },
              { label: "₹1.5L", val: 150000 },
              { label: "₹2.5L", val: 250000 },
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => setIncome(chip.val)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all cursor-pointer ${
                  income === chip.val
                    ? "bg-primary text-primary-foreground shadow-xs scale-105"
                    : "border border-border/80 bg-card/60 text-muted-foreground hover:bg-muted"
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-3 border-t border-border/60">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-foreground">Target Savings Rate</span>
            <span className="font-mono text-sm text-emerald-600 dark:text-emerald-400 font-black">
              {savingsRate}% ({formatCompactInr(monthlySavings)}/mo)
            </span>
          </div>

          <input
            type="range"
            min={10}
            max={60}
            step={5}
            value={savingsRate}
            onChange={(e) => setSavingsRate(Number(e.target.value))}
            aria-label="Target savings rate"
            className="mt-3 w-full accent-emerald-500 cursor-pointer h-2 rounded-lg bg-muted"
          />

          <div className="mt-2 flex flex-wrap gap-1.5">
            {[
              { label: "15% Relaxed", val: 15 },
              { label: "30% Optimal", val: 30 },
              { label: "50% F.I.R.E", val: 50 },
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => setSavingsRate(chip.val)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all cursor-pointer ${
                  savingsRate === chip.val
                    ? "bg-emerald-600 text-white shadow-xs scale-105"
                    : "border border-border/80 bg-card/60 text-muted-foreground hover:bg-muted"
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-3 border-t border-border/60 grid gap-3 sm:grid-cols-2">
          <div>
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              Horizon
            </span>
            <div className="mt-1.5 flex rounded-xl border border-border/80 bg-muted/60 p-1">
              {[3, 5, 10, 15].map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => setYears(y)}
                  className={`flex-1 rounded-lg py-1 text-xs font-bold transition-all cursor-pointer ${
                    years === y
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {y}Y
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              Benchmark Return
            </span>
            <div className="mt-1.5 flex rounded-xl border border-border/80 bg-muted/60 p-1">
              {[
                { label: "9% FD", val: 9 },
                { label: "12% Nifty", val: 12 },
                { label: "15% Alpha", val: 15 },
              ].map((item) => (
                <button
                  key={item.val}
                  type="button"
                  onClick={() => setCagr(item.val)}
                  className={`flex-1 rounded-lg py-1 text-xs font-bold transition-all cursor-pointer ${
                    cagr === item.val
                      ? "bg-emerald-600 text-white shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
