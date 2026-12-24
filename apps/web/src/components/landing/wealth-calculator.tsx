import { useWealthCalculator } from "./use-wealth-calculator";
import { WealthInputs } from "./wealth-inputs";
import { type WealthCalculatorProps, WealthResult } from "./wealth-result";

export function WealthCalculator({ onStartFree }: WealthCalculatorProps) {
  const state = useWealthCalculator();

  return (
    <div className="relative overflow-hidden rounded-[32px] border border-border/80 bg-card p-5 sm:p-8 md:p-10 shadow-2xl backdrop-blur-xl dark:border-border/50">
      <div className="pointer-events-none absolute -top-32 -right-32 size-96 rounded-full bg-primary/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -left-32 size-96 rounded-full bg-emerald-500/10 blur-3xl" />

      <div className="relative grid gap-8 lg:grid-cols-12 lg:items-stretch">
        <WealthInputs {...state} />

        <WealthResult {...state} onStartFree={onStartFree} />
      </div>
    </div>
  );
}
