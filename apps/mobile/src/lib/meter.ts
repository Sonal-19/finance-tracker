import type { Palette } from "@/lib/theme";

export function meterLook(value: number, max: number, c: Palette) {
  const ratio = max > 0 ? value / max : 0;
  return {
    ratio,
    color: ratio > 1 ? c.expense : ratio > 0.85 ? c.warning : c.income,
  };
}
