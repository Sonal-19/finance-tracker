import { themeCss } from "$/lib/utils/theme";
import { resolvePalette } from "$/lib/utils/theme-checks";
import {
  type DarkStyle,
  DEFAULT_DARK_STYLE,
  type GlassStyle,
  type ThemeChoice,
  type ThemeColors,
  type ThemeMode,
} from "$/lib/utils/theme-tokens";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type Theme = ThemeChoice;
export type ThemeVars = Record<ThemeMode, Record<string, string>>;

interface ThemeState {
  theme: Theme;
  systemDark: DarkStyle;
  vars: ThemeVars | null;
  glass: GlassStyle;
  setTheme: (t: Theme) => void;
  setSystemDark: (d: DarkStyle) => void;
  setGlass: (g: GlassStyle) => void;
  setVars: (vars: ThemeVars) => void;
}

const mql = () => window.matchMedia("(prefers-color-scheme: dark)");

export const defaultVars = (): ThemeVars => ({
  light: themeCss(resolvePalette("light", null), "light"),
  dark: themeCss(resolvePalette("dark", null), "dark"),
  amoled: themeCss(resolvePalette("amoled", null), "amoled"),
});

export function modeOf(theme: Theme, systemDark: DarkStyle): ThemeMode {
  if (theme !== "system") return theme;
  return mql().matches ? systemDark : "light";
}

const reducedTransparency = () =>
  window.matchMedia("(prefers-reduced-transparency: reduce)");
const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)");

const canBend = () =>
  !!(
    navigator as Navigator & {
      userAgentData?: { brands?: { brand: string }[] };
    }
  ).userAgentData?.brands?.some((b) => b.brand === "Chromium");

// Keep in step with the script in index.html.
export function glassOf(glass: GlassStyle): GlassStyle {
  if (glass === "off" || reducedTransparency().matches) return "off";
  if (glass === "liquid" && (reducedMotion().matches || !canBend()))
    return "frosted";
  return glass;
}

// Keep in step with the script in index.html.
export function applyTheme(
  theme = useThemeStore.getState().theme,
  systemDark = useThemeStore.getState().systemDark,
  vars = useThemeStore.getState().vars ?? defaultVars(),
  glass = useThemeStore.getState().glass,
) {
  const mode = modeOf(theme, systemDark);
  const root = document.documentElement;
  const shown = glassOf(glass);
  if (shown === "off") delete root.dataset.glass;
  else root.dataset.glass = shown;
  root.classList.toggle("dark", mode !== "light");
  root.dataset.theme = mode;
  for (const [name, value] of Object.entries(vars[mode]))
    root.style.setProperty(name, value);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute(
      "content",
      mode === "light" ? vars.light["--primary"]! : vars[mode]["--background"]!,
    );
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      theme: "system",
      systemDark: DEFAULT_DARK_STYLE,
      vars: null,
      glass: "off",
      setTheme: (theme) => {
        set({ theme });
        applyTheme();
      },
      setSystemDark: (systemDark) => {
        set({ systemDark });
        applyTheme();
      },
      setVars: (vars) => {
        set({ vars });
        applyTheme();
      },
      setGlass: (glass) => {
        set({ glass });
        applyTheme();
      },
    }),
    {
      name: "ft-theme",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      migrate: (saved) => ({
        ...(saved as ThemeState),
        systemDark: DEFAULT_DARK_STYLE,
        vars: null,
      }),
    },
  ),
);

if (typeof window !== "undefined") {
  mql().addEventListener("change", () => {
    if (useThemeStore.getState().theme === "system") applyTheme();
  });
  reducedTransparency().addEventListener("change", () => applyTheme());
  reducedMotion().addEventListener("change", () => applyTheme());
}

export const isDarkChoice = (t: Theme, systemDark: DarkStyle) =>
  modeOf(t, systemDark) !== "light";

export const useThemePreview = create<{
  preview: { admin?: ThemeColors | null; user?: ThemeColors | null } | null;
  setPreview: (
    p: { admin?: ThemeColors | null; user?: ThemeColors | null } | null,
  ) => void;
}>()((set) => ({
  preview: null,
  setPreview: (preview) => set({ preview }),
}));
