import {
  contrast,
  luminance,
  mix,
  normalizeHex,
  separation,
} from "./color-math";
import {
  BASE_PALETTES,
  DEFAULT_PRESET,
  MODE_LABEL,
  type Palette,
  type PaletteOverrides,
  THEME_MODES,
  THEME_PRESETS,
  THEME_TOKEN_IDS,
  type ThemeColors,
  type ThemeMode,
  type ThemeToken,
} from "./theme-tokens";

const MODE_KEY = { light: "LIGHT", dark: "DARK", amoled: "AMOLED" } as const;

export function cleanPalette(input: unknown): PaletteOverrides {
  const out: PaletteOverrides = {};
  if (typeof input !== "object" || input === null) return out;
  const src = input as Record<string, unknown>;
  for (const id of THEME_TOKEN_IDS) {
    const v = src[id];
    if (typeof v === "string") {
      const h = normalizeHex(v);
      if (h) out[id] = h;
    }
  }
  return out;
}

export const presetOf = (id: string | undefined) =>
  THEME_PRESETS.find((p) => p.id === id);

function presetColors(id: string | undefined, mode: ThemeMode) {
  const p = presetOf(id);
  if (!p) return {};
  return { primary: mode === "light" ? p.light : p.dark };
}

export function resolvePalette(
  mode: ThemeMode,
  admin: Partial<ThemeColors> | null | undefined,
  user?: Partial<ThemeColors> | null,
): Palette {
  const key = MODE_KEY[mode];
  const base = BASE_PALETTES[mode];
  const own: PaletteOverrides = {
    ...cleanPalette(admin?.[key]),
    ...cleanPalette(user?.[key]),
  };
  const palette = {
    ...base,
    ...presetColors(admin?.PRESET || DEFAULT_PRESET, mode),
    ...cleanPalette(admin?.[key]),
    ...(user?.PRESET ? presetColors(user.PRESET, mode) : {}),
    ...cleanPalette(user?.[key]),
  };
  if (!own.fill && (own.card || own.background || own.foreground))
    palette.fill = fillFor(palette, mode);
  return palette;
}

const fillFor = (p: Palette, mode: ThemeMode) =>
  mode === "light"
    ? mix(p.background, p.foreground, 0.04)
    : mix(p.card, p.foreground, 0.07);

const GLASS_TEXT = [
  { token: "foreground", what: "Text", min: 4.5 },
  { token: "mutedText", what: "Secondary text", min: 3 },
  { token: "primary", what: "Accent", min: 3 },
] as const satisfies readonly {
  token: ThemeToken;
  what: string;
  min: number;
}[];

const GLASS_ALPHA = { min: { light: 0.62, dark: 0.55 }, max: 0.94 };

const glassOver = (p: Palette, alpha: number) =>
  ["#ffffff", "#000000"].map((under) => mix(under, p.card, alpha));

const glassReadable = (p: Palette, alpha: number) =>
  glassOver(p, alpha).every((bg) =>
    GLASS_TEXT.every((t) => contrast(p[t.token], bg) >= t.min),
  );

export function glassAlpha(p: Palette, mode: ThemeMode) {
  const start = GLASS_ALPHA.min[mode === "light" ? "light" : "dark"];
  for (let pct = Math.round(start * 100); pct < GLASS_ALPHA.max * 100; pct += 2)
    if (glassReadable(p, pct / 100)) return pct / 100;
  return GLASS_ALPHA.max;
}

export type ThemeProblem = {
  token: ThemeToken;
  level: "error" | "warn";
  message: string;
};

const ratio = (r: number) => `${r.toFixed(1)}:1`;

export function themeProblems(p: Palette, mode: ThemeMode): ThemeProblem[] {
  const out: ThemeProblem[] = [];
  const text = (
    token: ThemeToken,
    what: string,
    min = 4.5,
    floor = 3,
  ): void => {
    const worst = Math.min(
      contrast(p[token], p.card),
      contrast(p[token], p.background),
    );
    if (worst < floor)
      out.push({
        token,
        level: "error",
        message: `${what}: unreadable on the background (${ratio(worst)}, needs ${ratio(min)})`,
      });
    else if (worst < min)
      out.push({
        token,
        level: "warn",
        message: `${what}: hard to read (${ratio(worst)}; ${ratio(min)} or more is recommended)`,
      });
  };
  text("foreground", "Text", 4.5, 4.5);
  text("mutedText", "Secondary text");
  text("primary", "Accent links");
  text("income", "Income amounts");
  text("expense", "Expense amounts");
  text("warning", "Warnings");
  text("destructive", "Error text");

  const onFill = contrast(p.foreground, p.fill);
  if (onFill < 4.5)
    out.push({
      token: "fill",
      level: onFill < 3 ? "error" : "warn",
      message: `Text: hard to read on fills (${ratio(onFill)}, needs 4.5:1)`,
    });
  const lift = contrast(p.fill, p.card);
  if (lift < 1.06)
    out.push({
      token: "fill",
      level: "warn",
      message: `Fills barely show on cards (${ratio(lift)})`,
    });

  for (const token of ["chartIncome", "chartExpense"] as const) {
    const c = contrast(p[token], p.card);
    if (c < 1.5)
      out.push({
        token,
        level: "error",
        message: `Chart colour vanishes into the card (${ratio(c)})`,
      });
    else if (c < 3)
      out.push({
        token,
        level: "warn",
        message: `Chart colour is faint on cards (${ratio(c)}; 3:1 recommended)`,
      });
  }

  const charts = separation(p.chartIncome, p.chartExpense);
  if (charts.distance < 12)
    out.push({
      token: "chartExpense",
      level: charts.distance < 5 ? "error" : "warn",
      message:
        charts.vision === "normal"
          ? "Income and expense chart colours look almost the same"
          : `Income and expense chart colours look alike with ${charts.vision}`,
    });
  const amounts = separation(p.income, p.expense, 5);
  if (amounts.distance < 5)
    out.push({
      token: "expense",
      level: "warn",
      message:
        amounts.vision === "normal"
          ? "Income and expense text look the same (the +/− signs still tell them apart)"
          : `Income and expense text look alike with ${amounts.vision} (the +/− signs still tell them apart)`,
    });

  const alpha = glassAlpha(p, mode);
  const backdrops = glassOver(p, alpha);
  for (const t of GLASS_TEXT) {
    const worst = Math.min(...backdrops.map((bg) => contrast(p[t.token], bg)));
    if (worst < t.min)
      out.push({
        token: t.token,
        level: "warn",
        message: `${t.what}: hard to read on glass over ${mode === "light" ? "dark" : "bright"} content (${ratio(worst)}, needs ${ratio(t.min)})`,
      });
  }

  const edge = contrast(p.border, p.card);
  if (edge < 1.12)
    out.push({
      token: "border",
      level: "warn",
      message: `Borders barely show on cards (${ratio(edge)})`,
    });

  const dark = mode !== "light";
  if (dark !== luminance(p.background) < 0.18)
    out.push({
      token: "background",
      level: "warn",
      message: dark
        ? "A light page background in a dark theme"
        : "A dark page background in the light theme",
    });
  if (mode === "amoled" && luminance(p.background) > 0.001)
    out.push({
      token: "background",
      level: "warn",
      message: "Not true black, so OLED pixels stay lit",
    });
  return out;
}

export function themeErrors(
  admin: Partial<ThemeColors> | null | undefined,
  user?: Partial<ThemeColors> | null,
) {
  const errors: string[] = [];
  for (const mode of THEME_MODES) {
    const p = resolvePalette(mode, admin, user);
    for (const problem of themeProblems(p, mode))
      if (problem.level === "error")
        errors.push(`${MODE_LABEL[mode]}: ${problem.message}`);
  }
  return errors;
}
