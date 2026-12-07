import {
  AlertTriangle,
  Check,
  IndianRupee,
  SmartphoneNfc,
  Zap,
} from "lucide-react";
import { formatAmount, toAmount } from "@/lib/format";
import { BUDGET_LIMIT, RAILS, type RailData, type RailId } from "./bento-data";

// The feature bento's five cards. State lives in FeatureBento so the phone
// tabs and the desktop grid share it.

export function UpiCard({
  activeRailData,
  selectedRail,
  setSelectedRail,
}: {
  activeRailData: RailData;
  selectedRail: RailId;
  setSelectedRail: (id: RailId) => void;
}) {
  return (
    <div className="relative flex h-full flex-col justify-between overflow-hidden rounded-[28px] border border-border/70 bg-card p-6 sm:p-8 shadow-sm transition-all duration-300 hover:border-primary/40 hover:shadow-xl dark:border-border/50">
      <div
        className={`pointer-events-none absolute -right-20 -top-20 size-72 rounded-full bg-gradient-to-br ${activeRailData.bgGlow} blur-3xl`}
      />

      <div>
        {/* Header Badges */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-xl bg-primary/10 text-primary">
              <SmartphoneNfc className="size-4" />
            </span>
            <span className="text-xs font-bold uppercase tracking-wider text-primary">
              Unified Payment Rails
            </span>
          </div>
          <span className="hidden sm:flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
            <Check className="size-3" /> Zero Double-Count
          </span>
        </div>

        {/* Highlight Headline */}
        <h3 className="mt-4 text-xl sm:text-2xl font-black tracking-tight text-foreground">
          Instant UPI Tags & Real Pocket Cash.
        </h3>

        {/* Quick Highlights Bar */}
        <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold">
          <span className="rounded-lg bg-muted/80 px-2.5 py-1 text-muted-foreground">
            ⚡ 0.2s Auto-Detect
          </span>
          <span className="rounded-lg bg-muted/80 px-2.5 py-1 text-muted-foreground">
            🏦 Bank ➔ Wallet Auto-Offset
          </span>
          <span className="rounded-lg bg-muted/80 px-2.5 py-1 text-muted-foreground">
            🔒 Zero SMS Scraping
          </span>
        </div>

        {/* Native Rails Pill Switcher */}
        <div className="mt-6 flex flex-wrap gap-1.5 sm:gap-2">
          {RAILS.map((rail) => {
            const isSelected = selectedRail === rail.id;
            return (
              <button
                key={rail.id}
                type="button"
                onClick={() => setSelectedRail(rail.id)}
                className={`relative flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-all cursor-pointer ${
                  isSelected
                    ? rail.activeColor
                    : "border border-border/80 bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <span>{rail.name}</span>
                <span
                  className={`text-[10px] font-medium ${isSelected ? "text-white" : ""}`}
                >
                  ({rail.badge})
                </span>
              </button>
            );
          })}
        </div>

        {/* Live Tactile Transaction Pill */}
        <div className="mt-5 rounded-2xl border border-border/80 bg-muted/40 p-4 transition-all duration-300">
          <div className="flex flex-col sm:flex-row items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-card border border-border/80 shadow-xs">
                <IndianRupee className="size-5 text-primary" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold text-foreground">
                  {activeRailData.merchant}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <span>{activeRailData.timing}</span>
                  <span>·</span>
                  <span className="font-semibold text-primary">
                    {activeRailData.autoTag}
                  </span>
                </p>
              </div>
            </div>
            <span className="shrink-0 text-base font-black text-rose-600 dark:text-rose-400">
              −{activeRailData.amount}
            </span>
          </div>
        </div>
      </div>

      {/* Tactile Native App Footer */}
      <div className="mt-6 flex flex-col sm:flex-row items-center justify-between border-t border-border/70 pt-4 text-xs font-bold text-muted-foreground">
        <span className="flex items-center gap-1 text-primary">
          <Zap className="size-3.5 fill-primary" /> Indian QR & UPI Optimized
        </span>
        <span className="text-[11px] text-muted-foreground">
          Tap any rail to preview
        </span>
      </div>
    </div>
  );
}

export function RadarCard({
  budgetSpend,
  setBudgetSpend,
}: {
  budgetSpend: number;
  setBudgetSpend: (n: number) => void;
}) {
  const budgetLimit = BUDGET_LIMIT;
  const budgetPct = Math.round((budgetSpend / budgetLimit) * 100);
  const isCritical = budgetPct >= 100;
  const isWarning = budgetPct >= 80 && budgetPct < 100;

  return (
    <div className="relative flex h-full flex-col justify-between overflow-hidden rounded-[28px] border border-border/70 bg-card p-6 sm:p-8 shadow-sm transition-all duration-300 hover:border-primary/40 hover:shadow-xl dark:border-border/50">
      <div
        className={`pointer-events-none absolute -right-20 -bottom-20 size-64 rounded-full blur-3xl transition-all duration-500 ${
          isCritical
            ? "bg-rose-500/15"
            : isWarning
              ? "bg-amber-500/15"
              : "bg-emerald-500/15"
        }`}
      />

      <div>
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="size-4" />
            </span>
            <span className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
              Pacing Radar
            </span>
          </div>
          <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-mono font-bold text-foreground">
            {budgetPct}% Limit
          </span>
        </div>

        {/* Highlight Headline */}
        <h3 className="mt-4 text-xl sm:text-2xl font-black tracking-tight text-foreground">
          80% & 100% Pre-Emptive Shield.
        </h3>

        {/* Quick Highlights Bar */}
        <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold">
          <span className="rounded-lg bg-muted/80 px-2.5 py-1 text-muted-foreground">
            🛡️ No Month-End Shock
          </span>
          <span className="rounded-lg bg-muted/80 px-2.5 py-1 text-muted-foreground">
            🔔 Instant Category Pacing
          </span>
        </div>

        {/* Interactive Native Spend Gauge Box */}
        <div className="mt-5 rounded-2xl border border-border/80 bg-muted/40 p-4">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-foreground">Simulate Spend</span>
            <span
              className={`font-mono text-sm ${
                isCritical
                  ? "text-rose-600 dark:text-rose-400 font-black"
                  : isWarning
                    ? "text-amber-600 dark:text-amber-400 font-black"
                    : "text-emerald-600 dark:text-emerald-400 font-extrabold"
              }`}
            >
              {formatAmount(toAmount(budgetSpend))} /{" "}
              {formatAmount(toAmount(8000))}
            </span>
          </div>

          {/* Slider */}
          <input
            type="range"
            min={3000}
            max={9500}
            step={250}
            value={budgetSpend}
            onChange={(e) => setBudgetSpend(Number(e.target.value))}
            aria-label="Amount spent this month"
            className="mt-3.5 w-full accent-primary cursor-pointer h-2 rounded-lg bg-muted"
          />

          {/* Segmented Visual Fuel Meter */}
          <div className="mt-3 relative h-3 w-full overflow-hidden rounded-full bg-muted/80 border border-border/60">
            <div
              className={`h-full transition-all duration-200 ${
                isCritical
                  ? "bg-rose-500 shadow-sm shadow-rose-500/50"
                  : isWarning
                    ? "bg-amber-500 shadow-sm shadow-amber-500/50"
                    : "bg-emerald-500 shadow-sm shadow-emerald-500/50"
              }`}
              style={{ width: `${Math.min(budgetPct, 100)}%` }}
            />
            {/* Markers for 80% and 100% */}
            <div className="absolute top-0 bottom-0 left-[80%] w-0.5 bg-foreground/20" />
          </div>

          {/* Live Status Badge */}
          <div className="mt-3 flex flex-col sm:flex-row items-center justify-between text-xs">
            <span className="text-muted-foreground font-medium text-[11px]">
              Threshold Status:
            </span>
            {isCritical ? (
              <span className="inline-flex items-center gap-1 font-black text-rose-600 dark:text-rose-400">
                <span className="size-2 rounded-full bg-rose-500 animate-pulse" />
                100%+ Hard Cap Exceeded
              </span>
            ) : isWarning ? (
              <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
                <span className="size-2 rounded-full bg-amber-500" />
                80% Caution Alert Triggered
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                <span className="size-2 rounded-full bg-emerald-500" />
                Healthy Pacing (Safe)
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="mt-6 flex items-center justify-between border-t border-border/70 pt-4 text-xs font-bold text-muted-foreground">
        <span className="text-foreground">Category Autoguard</span>
        <span className="text-[11px] text-muted-foreground">
          Drag slider to test
        </span>
      </div>
    </div>
  );
}
