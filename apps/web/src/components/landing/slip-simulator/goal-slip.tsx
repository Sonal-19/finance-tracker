import { PiggyBank } from "lucide-react";
import { motion } from "motion/react";

import { formatAmount, toAmount } from "@/lib/format";

import { GOAL_TARGET, goalSavedOf } from "./slip-data";

export function GoalSlip({ extraDeposit }: { extraDeposit: number }) {
  const goalTarget = GOAL_TARGET;
  const totalGoalSaved = goalSavedOf(extraDeposit);
  const goalPct = Math.round((totalGoalSaved / goalTarget) * 100);
  return (
    <motion.div
      key="slip-goal"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.2 }}
      className="pt-4 space-y-3"
    >
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary">
          <PiggyBank className="size-3" /> Goal #1: Liquid Reserve
        </span>
        <span className="rounded-md bg-income/15 px-2 py-0.5 text-[11px] font-bold text-income">
          {goalPct}% achieved
        </span>
      </div>

      <div>
        <h3 className="text-lg sm:text-xl font-bold text-foreground tracking-tight">
          Emergency Fund (6 Mos)
        </h3>
        <p className="text-xs text-muted-foreground">
          Target: {formatAmount(toAmount(goalTarget))} · Target: Dec 2026
        </p>
      </div>

      <div className="flex items-baseline gap-2 pt-0.5">
        <span className="text-3xl sm:text-4xl font-black tracking-tight text-primary font-mono">
          {formatAmount(toAmount(totalGoalSaved))}
        </span>
        <span className="text-xs font-semibold text-muted-foreground">
          of {formatAmount(toAmount(goalTarget))} goal
        </span>
      </div>

      <div className="space-y-2 rounded-2xl border border-border/70 bg-muted/30 dark:bg-black/30 dark:border-white/5 p-3">
        <div className="flex justify-between text-xs font-medium text-muted-foreground">
          <span>Saved: {formatAmount(toAmount(totalGoalSaved))}</span>
          <span>Target: {formatAmount(toAmount(goalTarget))}</span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted dark:bg-white/10">
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${Math.min(goalPct, 100)}%` }}
          />
        </div>
        <p className="text-[11px] text-muted-foreground">
          {goalTarget > totalGoalSaved
            ? `Only ${formatAmount(toAmount(goalTarget - totalGoalSaved))} away from 100% financial peace of mind.`
            : "🎉 Milestone 100% unlocked! Goal achieved."}
        </p>
      </div>
    </motion.div>
  );
}
