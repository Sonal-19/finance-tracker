import Storage from "expo-sqlite/kv-store";
import { useColorScheme } from "react-native";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  type DarkStyle,
  DEFAULT_PRESET,
  resolvePalette,
  type ThemeChoice,
  type ThemeColors,
  type ThemeMode,
  themeCss,
} from "$/lib/utils/theme";

/**
 * The theme engine: the same rules as the web (`$/lib/utils/theme`), resolved
 * as base palette → admin `SYSTEM_CONFIG.THEME` → the user's `THEME`. With an
 * account the choice lives in `user_config` and follows them to the web
 * (`useThemeSync`); without one it stays on this iPhone. Kept on the device
 * too, so the first frame is already in the right colours.
 */
export type ThemePrefs = {
  /** What this app shows; "system" follows iOS. */
  mode: ThemeChoice;
  /** The dark mode "system" switches to. */
  systemDark: DarkStyle;
  /** The user's colours over the admin's (preset + per-mode overrides). */
  user: ThemeColors;
  /** The admin's theme from `/api/auth/config`, cached. */
  admin: Partial<ThemeColors> | null;
};

const EMPTY: ThemeColors = { PRESET: "", LIGHT: {}, DARK: {}, AMOLED: {} };

type ThemeStore = ThemePrefs & {
  set: (patch: Partial<ThemePrefs>) => void;
  /** Back to "follow iOS" with the default colours (another user signed in). */
  reset: () => void;
};

export const useThemeStore = create<ThemeStore>()(
  persist(
    (set) => ({
      mode: "system",
      systemDark: "dark",
      user: EMPTY,
      admin: null,
      set: (patch) => set(patch),
      reset: () => set({ mode: "system", systemDark: "dark", user: EMPTY }),
    }),
    {
      name: "theme",
      // Synchronous storage: the persisted theme is there before first paint.
      storage: createJSONStorage(() => Storage),
      partialize: ({ set: _s, reset: _r, ...rest }) => rest,
    },
  ),
);

/** The colours screens use. Names follow the web's CSS variables. */
export type Palette = {
  mode: ThemeMode;
  dark: boolean;
  background: string;
  foreground: string;
  card: string;
  /** A slightly raised surface (inputs, chips, segmented controls). */
  surface: string;
  primary: string;
  /** Text/icons on a `primary` fill. */
  onPrimary: string;
  /** A soft accent tint and readable accent text on it. */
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
  /** Filled hero card behind white text. */
  hero: string;
  heroEnd: string;
};

const cache = new Map<string, Palette>();

/** A full palette for a mode and the stored colours (memoised: pure). */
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
  };
  if (cache.size > 32) cache.clear();
  cache.set(key, out);
  return out;
}

/** The mode shown now. `osScheme` is iOS's own (or the forced one). */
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
  return paletteFor(mode, admin, user);
}

/** The preset that's showing: the user's, else the admin's, else teal. */
export function usePresetId() {
  const user = useThemeStore((s) => s.user.PRESET);
  const admin = useThemeStore((s) => s.admin?.PRESET);
  return user || admin || DEFAULT_PRESET;
}
