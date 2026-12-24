import { CheckCircle2, Users } from "lucide-react";
import { motion } from "motion/react";

import { formatAmount, toAmount } from "@/lib/format";

import { MEMBERS, type Settled, TOTAL_BILL, YOUR_SHARE } from "./slip-data";

export function SplitSlip({ settled }: { settled: Settled }) {
  const totalBill = TOTAL_BILL;
  const yourShare = YOUR_SHARE;
  const members = MEMBERS;
  const unpaidTotal = members
    .filter((m) => !settled[m.id])
    .reduce((n, m) => n + m.share, 0);
  return (
    <motion.div
      key="slip-split"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.2 }}
      className="pt-4 space-y-3"
    >
      <div className="flex items-center justify-between">
        {unpaidTotal === 0 ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-income/30 bg-income/15 px-2.5 py-0.5 text-[11px] font-bold text-income">
            <CheckCircle2 className="size-3" /> ✓ 100% Fully Settled
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary">
            <Users className="size-3" /> 4 Friends · Shared Bill
          </span>
        )}
        <span className="text-[11px] font-semibold text-muted-foreground">
          Paid Upfront by You
        </span>
      </div>

      <div>
        <h3 className="text-lg sm:text-xl font-bold text-foreground tracking-tight">
          Goa Trip Beach Villa
        </h3>
        <p className="text-xs text-muted-foreground">
          Total Bill: {formatAmount(toAmount(totalBill))} · 4 Equal Splits
        </p>
      </div>

      <div className="flex items-baseline gap-2 pt-0.5">
        <span className="text-3xl sm:text-4xl font-black tracking-tight text-foreground font-mono">
          {formatAmount(toAmount(yourShare))}
        </span>
        <span className="text-xs font-semibold text-primary">
          Your exact personal share
        </span>
      </div>

      <div className="space-y-1.5 rounded-2xl border border-border/70 bg-muted/30 dark:bg-black/30 dark:border-white/5 p-3 text-xs">
        {members.map((m) => {
          const isPaid = settled[m.id];
          return (
            <div
              key={m.id}
              className="flex items-center justify-between py-0.5"
            >
              <span className="font-medium text-foreground">{m.name}</span>
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground font-mono">
                  {formatAmount(toAmount(m.share))}
                </span>
                {isPaid ? (
                  <span className="rounded-md bg-income/15 px-2 py-0.5 text-[10px] font-bold text-income">
                    Settled ✓
                  </span>
                ) : (
                  <span className="rounded-md bg-warning/20 px-2 py-0.5 text-[10px] font-bold text-warning">
                    Unpaid
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}
