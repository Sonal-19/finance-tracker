import {
  deepen,
  ensureContrast,
  lightnessOf,
  mix,
  onColor,
  withAlpha,
} from "./color-math";
import { cleanPalette, glassAlpha, presetOf } from "./theme-checks";
import type { Palette, ThemeColors, ThemeMode } from "./theme-tokens";

const HERO_LIGHTNESS = 0.52;

export function themeCss(p: Palette, mode: ThemeMode): Record<string, string> {
  const dark = mode !== "light";
  const accent = mix(p.card, p.primary, dark ? 0.16 : 0.1);
  const hero = ensureContrast(
    deepen(p.primary, HERO_LIGHTNESS),
    "#ffffff",
    4.5,
  );
  const glass = glassAlpha(p, mode);
  return {
    "--background": p.background,
    "--foreground": p.foreground,
    "--card": p.card,
    "--card-foreground": p.foreground,
    "--popover": dark ? mix(p.card, p.foreground, 0.03) : p.card,
    "--popover-foreground": p.foreground,
    "--primary": p.primary,
    "--primary-foreground": onColor(p.primary),
    "--secondary": p.fill,
    "--secondary-foreground": p.foreground,
    "--muted": p.fill,
    "--muted-foreground": p.mutedText,
    "--accent": accent,
    "--accent-foreground": ensureContrast(p.primary, accent, 4.5),
    "--destructive": p.destructive,
    "--destructive-foreground": onColor(p.destructive),
    "--border": p.border,
    "--input": mix(p.border, p.foreground, dark ? 0.08 : 0.06),
    "--ring": p.primary,
    "--income": p.income,
    "--expense": p.expense,
    "--warning": p.warning,
    "--chart-grid": p.border,
    "--chart-income": p.chartIncome,
    "--chart-expense": p.chartExpense,
    "--hero": hero,
    "--hero-end": deepen(hero, lightnessOf(hero) - 0.14),
    "--glass-fill": withAlpha(p.card, glass),
    "--glass-fill-strong": withAlpha(p.card, glass + (1 - glass) * 0.5),
    "--glass-border": withAlpha(
      dark ? mix(p.border, p.foreground, 0.15) : p.border,
      dark ? 0.7 : 0.8,
    ),
    "--glass-shine": withAlpha("#ffffff", dark ? 0.14 : 0.85),
  };
}

export function cleanThemeColors(input: Partial<ThemeColors>): ThemeColors {
  return {
    PRESET: presetOf(input.PRESET) ? (input.PRESET as string) : "",
    LIGHT: cleanPalette(input.LIGHT),
    DARK: cleanPalette(input.DARK),
    AMOLED: cleanPalette(input.AMOLED),
  };
}
