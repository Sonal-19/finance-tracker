import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  type DarkStyle,
  type GlassStyle,
  resolvePalette,
  type ThemeChoice,
  type ThemeColors,
  type ThemeMode,
  themeCss,
} from "$/lib/utils/theme";

export type Theme = ThemeChoice;
export type ThemeVars = Record<ThemeMode, Record<string, string>>;

interface ThemeState {
  /** This device's choice; follows the account's `THEME.MODE` once loaded. */
  theme: Theme;
  /** Which dark mode "system" switches to. */
  systemDark: DarkStyle;
  /** Resolved CSS variables per mode, kept so the first paint (index.html)
   * uses the right colours before anything loads. */
  vars: ThemeVars | null;
  /** Glass on the floating parts; follows the account's `THEME.GLASS`. */
  glass: GlassStyle;
  setTheme: (t: Theme) => void;
  setSystemDark: (d: DarkStyle) => void;
  setGlass: (g: GlassStyle) => void;
  setVars: (vars: ThemeVars) => void;
}

const mql = () => window.matchMedia("(prefers-color-scheme: dark)");

/** The code defaults, for before any config has loaded. */
export const defaultVars = (): ThemeVars => ({
  light: themeCss(resolvePalette("light", null), "light"),
  dark: themeCss(resolvePalette("dark", null), "dark"),
  amoled: themeCss(resolvePalette("amoled", null), "amoled"),
});

/** The mode a choice shows right now. */
export function modeOf(theme: Theme, systemDark: DarkStyle): ThemeMode {
  if (theme !== "system") return theme;
  return mql().matches ? systemDark : "light";
}

const reducedTransparency = () =>
  window.matchMedia("(prefers-reduced-transparency: reduce)");
const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)");

/** Chromium is the only engine that bends the backdrop through an SVG
 * filter (`backdrop-filter: url(#…)`); Safari and Firefox drop it. */
const canBend = () =>
  !!(
    navigator as Navigator & {
      userAgentData?: { brands?: { brand: string }[] };
    }
  ).userAgentData?.brands?.some((b) => b.brand === "Chromium");

/** The glass this device can show: off when the OS asks for less
 * transparency, and frosted instead of liquid for reduced motion or a
 * browser that can't bend the backdrop. Keep in step with index.html. */
export function glassOf(glass: GlassStyle): GlassStyle {
  if (glass === "off" || reducedTransparency().matches) return "off";
  if (glass === "liquid" && (reducedMotion().matches || !canBend()))
    return "frosted";
  return glass;
}

/** Puts a mode's colours on <html>. Keep in step with the script in index.html. */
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
      systemDark: "dark",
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
    { name: "ft-theme", storage: createJSONStorage(() => localStorage) },
  ),
);

/** Keep "system" in sync with OS changes. */
if (typeof window !== "undefined") {
  mql().addEventListener("change", () => {
    if (useThemeStore.getState().theme === "system") applyTheme();
  });
  // Accessibility settings changed while the app is open.
  reducedTransparency().addEventListener("change", () => applyTheme());
  reducedMotion().addEventListener("change", () => applyTheme());
}

/** Whether a choice shows one of the dark modes right now. */
export const isDarkChoice = (t: Theme, systemDark: DarkStyle) =>
  modeOf(t, systemDark) !== "light";

/** Colours being edited (Settings, System config), shown across the whole
 * app until saved or abandoned. Not persisted. */
export const useThemePreview = create<{
  preview: { admin?: ThemeColors | null; user?: ThemeColors | null } | null;
  setPreview: (
    p: { admin?: ThemeColors | null; user?: ThemeColors | null } | null,
  ) => void;
}>()((set) => ({
  preview: null,
  setPreview: (preview) => set({ preview }),
}));
