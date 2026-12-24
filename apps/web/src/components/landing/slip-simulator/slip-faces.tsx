import { AlertTriangle, Check } from "lucide-react";
import { motion } from "motion/react";

import { formatAmount, toAmount } from "@/lib/format";

import {
  BUDGET_CAP,
  budgetPctOf,
  UPI_AMOUNT,
  type UpiOption,
} from "./slip-data";

export function UpiSlip({ upiData }: { upiData: UpiOption }) {
  const amount = UPI_AMOUNT;
  return (
    <motion.div
      key="slip-upi"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.2 }}
      className="pt-4 space-y-3"
    >
      <div className="flex items-center justify-between">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${upiData.badgeBg}`}
        >
          <Check className="size-3 stroke-3" /> {upiData.badgeText}
        </span>
        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
          ✓ Deducted
        </span>
      </div>

      <div>
        <h3 className="text-lg sm:text-xl font-bold text-foreground tracking-tight">
          Nature Basket Provisions
        </h3>
        <p className="text-xs text-muted-foreground">
          Mumbai, Bandra West · Category: Groceries
        </p>
      </div>

      <div className="flex items-baseline gap-2 pt-0.5">
        <span className="text-3xl sm:text-4xl font-black tracking-tight text-foreground font-mono">
          −{formatAmount(toAmount(amount))}
        </span>
        <span className="text-xs font-semibold text-muted-foreground">
          via {upiData.name}
        </span>
      </div>

      <div className="space-y-2 rounded-2xl border border-border/70 bg-muted/30 dark:bg-black/30 dark:border-white/5 p-3 text-xs">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Debit Origin</span>
          <span className="font-semibold text-foreground">
            {upiData.account}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Monthly Grocery Cap</span>
          <span className="font-semibold text-foreground">
            ₹14,000 (₹3,200 remaining)
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Privacy Protection</span>
          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
            Zero SMS Scraping
          </span>
        </div>
      </div>
    </motion.div>
  );
}

export function BudgetSlip({ simSpend }: { simSpend: number }) {
  const budgetCap = BUDGET_CAP;
  const budgetPct = budgetPctOf(simSpend);
  return (
    <motion.div
      key="slip-budget"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.2 }}
      className="pt-4 space-y-3"
    >
      <div className="flex items-center justify-between">
        {budgetPct >= 100 ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-destructive/30 bg-destructive/15 px-2.5 py-0.5 text-[11px] font-bold text-destructive">
            <AlertTriangle className="size-3" /> 🚨 100%+ Limit Breached
          </span>
        ) : budgetPct >= 80 ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-warning/15 px-2.5 py-0.5 text-[11px] font-bold text-warning">
            <AlertTriangle className="size-3" /> ⚠️ 80% Caution Alert
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-income/30 bg-income/15 px-2.5 py-0.5 text-[11px] font-bold text-income">
            <Check className="size-3" /> ✓ On Track (Safe)
          </span>
        )}
        <span className="rounded-md bg-muted/80 dark:bg-white/10 px-2 py-0.5 text-[11px] font-mono font-bold text-muted-foreground">
          {budgetPct}% spent
        </span>
      </div>

      <div>
        <h3 className="text-lg sm:text-xl font-bold text-foreground tracking-tight">
          Dining & Weekend Outings
        </h3>
        <p className="text-xs text-muted-foreground">
          Monthly Cap: {formatAmount(toAmount(budgetCap))} · Cycle: Oct 2026
        </p>
      </div>

      <div className="flex items-baseline gap-2 pt-0.5">
        <span
          className={`text-3xl sm:text-4xl font-black tracking-tight font-mono ${
            budgetPct >= 100
              ? "text-destructive"
              : budgetPct >= 80
                ? "text-warning"
                : "text-foreground"
          }`}
        >
          {formatAmount(toAmount(simSpend))}
        </span>
        <span className="text-xs font-semibold text-muted-foreground">
          of {formatAmount(toAmount(budgetCap))} cap
        </span>
      </div>

      <div className="space-y-2 rounded-2xl border border-border/70 bg-muted/30 dark:bg-black/30 dark:border-white/5 p-3">
        <div className="flex justify-between text-xs font-medium text-muted-foreground">
          <span>Spent: {formatAmount(toAmount(simSpend))}</span>
          <span>Cap: {formatAmount(toAmount(budgetCap))}</span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted dark:bg-white/10">
          <div
            className={`h-full transition-all duration-300 ${
              budgetPct >= 100
                ? "bg-destructive"
                : budgetPct >= 80
                  ? "bg-warning"
                  : "bg-income"
            }`}
            style={{ width: `${Math.min(budgetPct, 100)}%` }}
          />
        </div>
        <p className="text-[11px] text-muted-foreground">
          {simSpend > budgetCap
            ? `🚨 Exceeded monthly cap by ${formatAmount(toAmount(simSpend - budgetCap))}! Dashboard lock engaged.`
            : `${formatAmount(toAmount(budgetCap - simSpend))} remaining before hitting your monthly cap.`}
        </p>
      </div>
    </motion.div>
  );
}
