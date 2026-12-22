import type { Palette } from "@/lib/theme";

/** How full a budget is and its bar's colour: expense-orange past 100%,
 * a warning close to it. */
export function meterLook(value: number, max: number, c: Palette) {
  const ratio = max > 0 ? value / max : 0;
  return {
    ratio,
    color: ratio > 1 ? c.expense : ratio > 0.85 ? "#eab308" : c.income,
  };
}
