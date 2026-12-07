import {
  ArrowRight,
  Calculator,
  Lock,
  ShieldCheck,
  TrendingUp,
  Wallet,
  Zap,
} from "lucide-react";
import { useState } from "react";
import { formatAmount, formatAmountShort, toAmount } from "@/lib/format";

/* -------------------------------------------------------------------------- */
/*                     INTERACTIVE WEALTH CALCULATOR                          */
/* -------------------------------------------------------------------------- */

interface WealthCalculatorProps {
  onStartFree?: () => void;
}

export function WealthCalculator({ onStartFree }: WealthCalculatorProps) {
  // Monthly take-home salary
  const [income, setIncome] = useState<number>(75000);
  // Target savings rate percentage
  const [savingsRate, setSavingsRate] = useState<number>(30);
  // Time horizon in years
  const [years, setYears] = useState<number>(5);
  // Expected annual CAGR return
  const [cagr, setCagr] = useState<number>(12);

  // Dynamic calculations
  const monthlySavings = (income * savingsRate) / 100;
  const yearlySavings = monthlySavings * 12;
  const months = years * 12;
  const r = cagr / 100 / 12;

  // Future Value using SIP compounding formula
  const futureValue = Math.round(
    monthlySavings * (((1 + r) ** months - 1) / r) * (1 + r),
  );
  const totalInvested = monthlySavings * months;
  const compoundInterest = Math.max(0, futureValue - totalInvested);
  const principalRatio = Math.max(
    8,
    Math.min(92, Math.round((totalInvested / futureValue) * 100)),
  );
  const gainRatio = 100 - principalRatio;
  const multiplier = (futureValue / (totalInvested || 1)).toFixed(2);

  const formatCompactInr = (val: number) => formatAmountShort(toAmount(val));

  return (
    <div className="relative overflow-hidden rounded-[32px] border border-border/80 bg-card p-5 sm:p-8 md:p-10 shadow-2xl backdrop-blur-xl dark:border-border/50">
      {/* Radiant ambient glow orbs */}
      <div className="pointer-events-none absolute -top-32 -right-32 size-96 rounded-full bg-primary/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -left-32 size-96 rounded-full bg-emerald-500/10 blur-3xl" />

      {/* Main Grid: Responsive 2-Column Desktop / Fluid Stacked Mobile */}
      <div className="relative grid gap-8 lg:grid-cols-12 lg:items-stretch">
        {/* ------------------------------------------------------------------ */}
        {/*           PANEL A: NATIVE MOBILE TACTILE CONTROLS (5 COLS)         */}
        {/* ------------------------------------------------------------------ */}
        <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
          <div>
            {/* Header Badge */}
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3.5 py-1 text-xs font-bold text-primary">
                <Calculator className="size-3.5" /> Compound Wealth Engine
              </span>
            </div>

            {/* Punchy Title */}
            <h3 className="mt-3 text-2xl sm:text-3xl font-black tracking-tight text-foreground">
              Turn Daily Leaks Into <br className="hidden sm:inline" />
              <span className="text-gradient-primary">
                Generational Capital
              </span>
              .
            </h3>
            <p className="mt-2 text-xs sm:text-sm text-muted-foreground">
              Tweak parameters to project compounding power on your monthly
              surplus.
            </p>
          </div>

          {/* Interactive Native Input Modules */}
          <div className="space-y-5 rounded-2xl border border-border/80 bg-muted/40 p-4 sm:p-5">
            {/* Control 1: Monthly Income */}
            <div>
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-foreground">Monthly In-Hand</span>
                <span className="font-mono text-sm text-primary font-black">
                  {formatAmount(toAmount(income))}
                </span>
              </div>

              {/* Slider */}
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

              {/* Native Quick Thumb Chips */}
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

            {/* Control 2: Savings Velocity */}
            <div className="pt-3 border-t border-border/60">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-foreground">Target Savings Rate</span>
                <span className="font-mono text-sm text-emerald-600 dark:text-emerald-400 font-black">
                  {savingsRate}% ({formatCompactInr(monthlySavings)}/mo)
                </span>
              </div>

              {/* Slider */}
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

              {/* Native Quick Thumb Chips */}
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

            {/* Control 3: Time Horizon & CAGR Benchmarks */}
            <div className="pt-3 border-t border-border/60 grid gap-3 sm:grid-cols-2">
              {/* Horizon Segmented */}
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

              {/* Expected CAGR */}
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

        {/* ------------------------------------------------------------------ */}
        {/*           PANEL B: HIGH-IMPACT VISUAL CORPUS SHOWCASE (7 COLS)     */}
        {/* ------------------------------------------------------------------ */}
        <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
          {/* Main Hero Projection Card */}
          <div className="relative overflow-hidden rounded-3xl border border-primary/30 bg-gradient-to-br from-primary/10 via-card to-emerald-500/5 p-6 sm:p-8 shadow-inner">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-primary flex items-center gap-1.5">
                <TrendingUp className="size-4" /> Projected Total Wealth (
                {years} Years)
              </span>
              <span className="hidden sm:block rounded-full bg-primary/20 px-2.5 py-0.5 text-[11px] font-bold text-primary">
                {cagr}% CAGR
              </span>
            </div>

            {/* Giant Highlight Number */}
            <div className="mt-4">
              <p className="text-4xl sm:text-5xl font-black tracking-tight text-foreground">
                {formatCompactInr(futureValue)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground font-mono">
                {formatAmount(toAmount(futureValue))} total compound corpus
              </p>
            </div>

            {/* Highlight Growth Badge */}
            <div className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-500/15 border border-emerald-500/25 px-3 py-1.5 text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
              <Zap className="size-3.5 fill-emerald-500" />
              <span>
                +{formatCompactInr(compoundInterest)} ({gainRatio}%) in Pure
                Compound Growth
              </span>
            </div>

            {/* Dual-Segment Visual Allocation Bar */}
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
                  className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-300 shadow-sm"
                  style={{ width: `${gainRatio}%` }}
                />
              </div>

              {/* Legend */}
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

          {/* 3 Native Mobile App KPI Tiles */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl border border-border/80 bg-muted/30 p-3.5">
              <span className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
                <Wallet className="size-3 text-primary" /> Monthly Surplus
              </span>
              <p className="mt-1 text-base font-black text-foreground">
                {formatAmount(toAmount(monthlySavings))}
              </p>
              <p className="text-[10px] text-muted-foreground">
                Retained cashflow
              </p>
            </div>

            <div className="rounded-2xl border border-border/80 bg-muted/30 p-3.5">
              <span className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
                <ShieldCheck className="size-3 text-emerald-500" /> 1-Year
                Reserve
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

          {/* Native Action Footer */}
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
      </div>
    </div>
  );
}
