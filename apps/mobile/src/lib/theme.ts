import { themeCss } from "$/lib/utils/theme";
import { resolvePalette } from "$/lib/utils/theme-checks";
import {
  BASE_PALETTES,
  type DarkStyle,
  DEFAULT_DARK_STYLE,
  DEFAULT_PRESET,
  type ThemeChoice,
  type ThemeColors,
  type ThemeMode,
} from "$/lib/utils/theme-tokens";
import { useEffect, useState } from "react";
import { AppState, useColorScheme } from "react-native";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { materialYouAvailable, materialYouColors } from "@/lib/material-you";

import { kv } from "./kv";

export type ThemePrefs = {
  mode: ThemeChoice;
  systemDark: DarkStyle;
  user: ThemeColors;
  admin: Partial<ThemeColors> | null;
  materialYou: boolean;
};

const EMPTY: ThemeColors = { PRESET: "", LIGHT: {}, DARK: {}, AMOLED: {} };

type ThemeStore = ThemePrefs & {
  set: (patch: Partial<ThemePrefs>) => void;
  reset: () => void;
};

export const useThemeStore = create<ThemeStore>()(
  persist(
    (set) => ({
      mode: "system",
      systemDark: DEFAULT_DARK_STYLE,
      user: EMPTY,
      admin: null,
      materialYou: false,
      set: (patch) => set(patch),
      reset: () =>
        set({ mode: "system", systemDark: DEFAULT_DARK_STYLE, user: EMPTY }),
    }),
    {
      name: "theme",
      version: 1,
      migrate: (saved) => ({
        ...(saved as ThemePrefs),
        systemDark: DEFAULT_DARK_STYLE,
        materialYou: false,
      }),
      storage: createJSONStorage(() => kv),
      partialize: ({ set: _s, reset: _r, ...rest }) => rest,
    },
  ),
);

export type Palette = {
  mode: ThemeMode;
  dark: boolean;
  background: string;
  foreground: string;
  card: string;
  surface: string;
  primary: string;
  onPrimary: string;
  accent: string;
  accentText: string;
  muted: string;
  border: string;
  income: string;
  expense: string;
  chartIncome: string;
  chartExpense: string;
  warning: string;
  destructive: string;
  onDestructive: string;
  hero: string;
  heroEnd: string;
  navBar: string;
  wallpaper: boolean;
};

const cache = new Map<string, Palette>();

export function paletteFor(
  mode: ThemeMode,
  admin: Partial<ThemeColors> | null,
  user: Partial<ThemeColors> | null,
): Palette {
  const key = JSON.stringify([mode, admin, user]);
  const hit = cache.get(key);
  if (hit) return hit;
  const p = resolvePalette(mode, admin, user);
  const css = themeCss(p, mode);
  const out: Palette = {
    mode,
    dark: mode !== "light",
    background: p.background,
    foreground: p.foreground,
    card: p.card,
    surface: css["--secondary"]!,
    primary: p.primary,
    onPrimary: css["--primary-foreground"]!,
    accent: css["--accent"]!,
    accentText: css["--accent-foreground"]!,
    muted: p.mutedText,
    border: p.border,
    income: p.income,
    expense: p.expense,
    chartIncome: p.chartIncome,
    chartExpense: p.chartExpense,
    warning: p.warning,
    destructive: p.destructive,
    onDestructive: css["--destructive-foreground"]!,
    hero: css["--hero"]!,
    heroEnd: css["--hero-end"]!,
    navBar: p.card,
    wallpaper: false,
  };
  if (cache.size > 32) cache.clear();
  cache.set(key, out);
  return out;
}

export function modeOf(
  choice: ThemeChoice,
  systemDark: DarkStyle,
  osScheme: "light" | "dark" | null | undefined,
): ThemeMode {
  if (choice !== "system") return choice;
  return osScheme === "dark" ? systemDark : "light";
}

export function useThemeMode(): ThemeMode {
  const scheme = useColorScheme();
  const mode = useThemeStore((s) => s.mode);
  const systemDark = useThemeStore((s) => s.systemDark);
  return modeOf(mode, systemDark, scheme);
}

export function useColors(): Palette {
  const mode = useThemeMode();
  const admin = useThemeStore((s) => s.admin);
  const user = useThemeStore((s) => s.user);
  const wallpaper = useThemeStore((s) => s.materialYou) && materialYouAvailable;
  useAppActiveTick(wallpaper);
  if (!wallpaper) return paletteFor(mode, admin, user);
  return materialPalette(mode, admin, user);
}

function materialPalette(
  mode: ThemeMode,
  admin: Partial<ThemeColors> | null,
  user: Partial<ThemeColors> | null,
): Palette {
  const black = BASE_PALETTES.amoled;
  const m = materialYouColors(mode === "light" ? "light" : "dark");
  if (!m) return paletteFor(mode, admin, user);
  const key = mode === "light" ? "LIGHT" : mode === "dark" ? "DARK" : "AMOLED";
  const tokens =
    mode === "amoled"
      ? {
          ...m.tokens,
          background: black.background,
          card: black.card,
          fill: black.fill,
          border: black.border,
        }
      : m.tokens;
  const base = paletteFor(mode, admin, {
    PRESET: "",
    LIGHT: {},
    DARK: {},
    AMOLED: {},
    [key]: tokens,
  });
  return {
    ...base,
    accent: m.accent,
    accentText: m.accentText,
    navBar: mode === "amoled" ? "#000000" : m.navBar,
    wallpaper: true,
  };
}

function useAppActiveTick(on: boolean) {
  const [, bump] = useState(0);
  useEffect(() => {
    if (!on) return;
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") bump((n) => n + 1);
    });
    return () => sub.remove();
  }, [on]);
}

export function usePresetId() {
  const user = useThemeStore((s) => s.user.PRESET);
  const admin = useThemeStore((s) => s.admin?.PRESET);
  return user || admin || DEFAULT_PRESET;
}
