import { RotateCcw } from "lucide-react";

import { formatAmount, toAmount } from "@/lib/format";

import {
  MEMBERS,
  type Settled,
  UPI_OPTIONS,
  type UpiOption,
} from "./slip-data";

// The controls beside the slip, one panel per face.

export function UpiControls({
  upiData,
  selectedUpi,
  onSelect,
}: {
  upiData: UpiOption;
  selectedUpi: string;
  onSelect: (id: string) => void;
}) {
  const setSelectedUpi = onSelect;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-primary">
          Interactive Controls
        </span>
        <span className="text-[11px] text-muted-foreground">
          Tap to test tags
        </span>
      </div>
      <h4 className="text-base sm:text-lg font-bold text-foreground">
        Switch Payment Tag in Real Time
      </h4>
      <p className="text-xs text-muted-foreground leading-relaxed">
        Tag Google Pay, PhonePe, Paytm, or pocket cash in a single tap. Balances
        sync without double-counting ATM withdrawals.
      </p>

      <div className="grid grid-cols-2 gap-2 pt-2">
        {UPI_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setSelectedUpi(opt.id)}
            className={`flex items-center gap-2 rounded-xl p-2.5 text-xs font-bold transition-all cursor-pointer ${
              selectedUpi === opt.id
                ? "bg-primary text-primary-foreground shadow-md scale-[1.02]"
                : "border border-border/80 bg-muted/40 text-foreground hover:bg-muted active:scale-95 dark:border-white/10 dark:bg-white/5"
            }`}
          >
            <span className="size-2 rounded-full bg-current" />
            <span>{opt.name}</span>
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-border/70 bg-muted/30 dark:bg-black/30 dark:border-white/5 p-3 text-xs text-muted-foreground">
        💡 <b className="text-foreground">Tactile Note:</b> {upiData.note}
      </div>
    </div>
  );
}

export function BudgetControls({
  simSpend,
  setSimSpend,
}: {
  simSpend: number;
  setSimSpend: (n: number) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-primary">
          Interactive Controls
        </span>
        <span className="text-[11px] font-semibold text-primary">
          {formatAmount(toAmount(simSpend))} simulated
        </span>
      </div>
      <h4 className="text-base sm:text-lg font-bold text-foreground">
        Simulate Spend Pacing Alerts
      </h4>
      <p className="text-xs text-muted-foreground leading-relaxed">
        Drag the slider to test the dynamic 80% caution amber trigger and 100%
        budget limit red warning.
      </p>

      {/* Slider */}
      <div className="space-y-2 pt-2">
        <input
          type="range"
          min={4500}
          max={9000}
          step={250}
          value={simSpend}
          onChange={(e) => setSimSpend(Number(e.target.value))}
          aria-label="Monthly spending"
          className="w-full accent-primary cursor-pointer"
        />
        <div className="flex justify-between text-[11px] font-medium text-muted-foreground">
          <span>Safe (₹4.5K)</span>
          <span>80% Alert (₹6.4K)</span>
          <span>100% Cap (₹8K)</span>
        </div>
      </div>

      {/* Quick Presets */}
      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          onClick={() => setSimSpend(5500)}
          className="rounded-lg border border-border bg-muted/50 dark:border-white/10 dark:bg-white/5 px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-muted active:scale-95 cursor-pointer"
        >
          Safe: ₹5.5K
        </button>
        <button
          type="button"
          onClick={() => setSimSpend(6800)}
          className="rounded-lg border border-warning/30 bg-warning/15 px-2.5 py-1 text-xs font-semibold text-warning hover:bg-warning/25 active:scale-95 cursor-pointer"
        >
          ⚠️ 80% Alert: ₹6.8K
        </button>
        <button
          type="button"
          onClick={() => setSimSpend(8500)}
          className="rounded-lg border border-destructive/30 bg-destructive/15 px-2.5 py-1 text-xs font-semibold text-destructive hover:bg-destructive/25 active:scale-95 cursor-pointer"
        >
          🚨 Cap: ₹8.5K
        </button>
      </div>
    </div>
  );
}

export function SplitControls({
  settled,
  toggleSettle,
}: {
  settled: Settled;
  toggleSettle: (id: string) => void;
}) {
  const members = MEMBERS;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-primary">
          Interactive Controls
        </span>
        <span className="text-[11px] text-muted-foreground">
          One-tap settlement
        </span>
      </div>
      <h4 className="text-base sm:text-lg font-bold text-foreground">
        Settle Group Trip IOUs
      </h4>
      <p className="text-xs text-muted-foreground leading-relaxed">
        Tap to mark friends as settled when they transfer their share via UPI.
        No awkward math in WhatsApp group chats.
      </p>

      <div className="space-y-2 pt-1">
        {members.map((m) => {
          const isPaid = settled[m.id];
          return (
            <div
              key={m.id}
              className="flex items-center justify-between rounded-xl border border-border/80 bg-muted/40 dark:border-white/10 dark:bg-white/5 p-2.5 text-xs"
            >
              <div>
                <p className="font-bold text-foreground">{m.name}</p>
                <p className="text-[11px] text-muted-foreground">{m.phone}</p>
              </div>
              <button
                type="button"
                onClick={() => toggleSettle(m.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                  isPaid
                    ? "bg-income text-white shadow-xs"
                    : "border border-primary/30 bg-primary/10 text-primary hover:bg-primary/20 active:scale-95"
                }`}
              >
                {isPaid ? "Settled ✓" : "Settle UPI"}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function GoalControls({
  extraDeposit,
  setExtraDeposit,
}: {
  extraDeposit: number;
  setExtraDeposit: (f: (n: number) => number) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-primary">
          Interactive Controls
        </span>
        <span className="text-[11px] text-muted-foreground">
          SIP Compound Test
        </span>
      </div>
      <h4 className="text-base sm:text-lg font-bold text-foreground">
        Simulate Monthly Savings Deposits
      </h4>
      <p className="text-xs text-muted-foreground leading-relaxed">
        Add monthly savings to watch incremental rupee deposits compound toward
        your ₹3,00,000 emergency buffer.
      </p>

      <div className="grid grid-cols-3 gap-2 pt-1">
        {[5000, 15000, 25000].map((amt) => (
          <button
            key={amt}
            type="button"
            onClick={() =>
              setExtraDeposit((prev) => Math.min(75000, prev + amt))
            }
            className="rounded-xl border border-primary/30 bg-primary/10 p-2.5 text-center text-xs font-bold text-primary hover:bg-primary/20 active:scale-95 cursor-pointer"
          >
            +{formatAmount(toAmount(amt))}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between border-t border-border/70 dark:border-white/10 pt-2 text-xs">
        <span className="text-muted-foreground">
          Simulated additions: +{formatAmount(toAmount(extraDeposit))}
        </span>
        <button
          type="button"
          onClick={() => setExtraDeposit(() => 0)}
          className="flex items-center gap-1 font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
        >
          <RotateCcw className="size-3" /> Reset
        </button>
      </div>
    </div>
  );
}
