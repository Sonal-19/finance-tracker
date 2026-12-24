import {
  ArrowRight,
  Lock,
  ShieldCheck,
  TrendingUp,
  Wallet,
  Zap,
} from "lucide-react";

import { formatAmount, toAmount } from "@/lib/format";

import type { WealthCalculatorState } from "./use-wealth-calculator";

export interface WealthCalculatorProps {
  onStartFree?: () => void;
}

export function WealthResult({
  years,
  cagr,
  formatCompactInr,
  futureValue,
  compoundInterest,
  gainRatio,
  multiplier,
  principalRatio,
  totalInvested,
  monthlySavings,
  yearlySavings,
  onStartFree,
}: Pick<
  WealthCalculatorState,
  | "years"
  | "cagr"
  | "formatCompactInr"
  | "futureValue"
  | "compoundInterest"
  | "gainRatio"
  | "multiplier"
  | "principalRatio"
  | "totalInvested"
  | "monthlySavings"
  | "yearlySavings"
> &
  Pick<WealthCalculatorProps, "onStartFree">) {
  return (
    <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
      <div className="relative overflow-hidden rounded-3xl border border-primary/30 bg-linear-to-br from-primary/10 via-card to-emerald-500/5 p-6 sm:p-8 shadow-inner">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase tracking-wider text-primary flex items-center gap-1.5">
            <TrendingUp className="size-4" /> Projected Total Wealth ({years}{" "}
            Years)
          </span>
          <span className="hidden sm:block rounded-full bg-primary/20 px-2.5 py-0.5 text-[11px] font-bold text-primary">
            {cagr}% CAGR
          </span>
        </div>

        <div className="mt-4">
          <p className="text-4xl sm:text-5xl font-black tracking-tight text-foreground">
            {formatCompactInr(futureValue)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground font-mono">
            {formatAmount(toAmount(futureValue))} total compound corpus
          </p>
        </div>

        <div className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-500/15 border border-emerald-500/25 px-3 py-1.5 text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
          <Zap className="size-3.5 fill-emerald-500" />
          <span>
            +{formatCompactInr(compoundInterest)} ({gainRatio}%) in Pure
            Compound Growth
          </span>
        </div>

        <div className="mt-6">
          <div className="flex justify-between text-[11px] font-bold text-muted-foreground mb-1.5">
            <span className="text-foreground">Capital Composition</span>
            <span>{multiplier}x Wealth Multiplier</span>
          </div>
          <div className="relative h-3.5 w-full overflow-hidden rounded-full bg-muted border border-border/80 flex">
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{ width: `${principalRatio}%` }}
            />
            <div
              className="h-full bg-linear-to-r from-emerald-500 to-teal-400 transition-all duration-300 shadow-sm"
              style={{ width: `${gainRatio}%` }}
            />
          </div>

          <div className="mt-2.5 flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-muted-foreground">
              <span className="size-2.5 rounded-full bg-primary" />
              <span>
                Invested:{" "}
                <strong className="text-foreground">
                  {formatCompactInr(totalInvested)}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
              <span className="size-2.5 rounded-full bg-emerald-500" />
              <span>
                Interest:{" "}
                <strong className="text-emerald-600 dark:text-emerald-400">
                  +{formatCompactInr(compoundInterest)}
                </strong>
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl border border-border/80 bg-muted/30 p-3.5">
          <span className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
            <Wallet className="size-3 text-primary" /> Monthly Surplus
          </span>
          <p className="mt-1 text-base font-black text-foreground">
            {formatAmount(toAmount(monthlySavings))}
          </p>
          <p className="text-[10px] text-muted-foreground">Retained cashflow</p>
        </div>

        <div className="rounded-2xl border border-border/80 bg-muted/30 p-3.5">
          <span className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
            <ShieldCheck className="size-3 text-emerald-500" /> 1-Year Reserve
          </span>
          <p className="mt-1 text-base font-black text-emerald-600 dark:text-emerald-400">
            {formatCompactInr(yearlySavings)}
          </p>
          <p className="text-[10px] text-muted-foreground">Liquid runway</p>
        </div>

        <div className="rounded-2xl border border-border/80 bg-muted/30 p-3.5">
          <span className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
            <TrendingUp className="size-3 text-teal-500" /> Multiplier
          </span>
          <p className="mt-1 text-base font-black text-teal-600 dark:text-teal-400">
            {multiplier}x
          </p>
          <p className="text-[10px] text-muted-foreground">
            Capital efficiency
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
        <p className="text-xs text-muted-foreground font-medium flex items-center gap-1.5">
          <Lock className="size-3.5 text-primary" /> 100% Private · Zero
          tracking telemetry
        </p>
        {onStartFree && (
          <button
            type="button"
            onClick={onStartFree}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-xs font-bold text-primary-foreground shadow-md transition-all hover:bg-primary/90 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
          >
            <span>Lock In Your Wealth Plan</span>
            <ArrowRight className="size-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
