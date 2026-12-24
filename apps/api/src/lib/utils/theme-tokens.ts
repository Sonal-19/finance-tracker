// No imports: the web and mobile apps import this file too.

export const THEME_MODES = ["light", "dark", "amoled"] as const;

export type ThemeMode = (typeof THEME_MODES)[number];

export const THEME_CHOICES = ["system", ...THEME_MODES] as const;

export type ThemeChoice = (typeof THEME_CHOICES)[number];

export const DARK_STYLES = ["dark", "amoled"] as const;

export type DarkStyle = (typeof DARK_STYLES)[number];

export const DEFAULT_DARK_STYLE: DarkStyle = "amoled";

export const GLASS_STYLES = ["off", "frosted", "liquid"] as const;

export type GlassStyle = (typeof GLASS_STYLES)[number];

export const THEME_TOKENS = [
  { id: "primary", label: "Accent", hint: "Buttons, links, highlights" },
  { id: "background", label: "Page background", hint: "Behind everything" },
  { id: "card", label: "Cards", hint: "Panels, sheets and menus" },
  { id: "fill", label: "Fills", hint: "Inputs, chips, bar tracks" },
  { id: "foreground", label: "Text", hint: "Body text and headings" },
  { id: "mutedText", label: "Secondary text", hint: "Hints, dates, labels" },
  { id: "border", label: "Borders", hint: "Card edges and dividers" },
  { id: "income", label: "Income text", hint: "+ amounts" },
  { id: "expense", label: "Expense text", hint: "− amounts" },
  { id: "chartIncome", label: "Income in charts", hint: "Bars and lines" },
  { id: "chartExpense", label: "Expense in charts", hint: "Bars and lines" },
  { id: "warning", label: "Warnings", hint: "Budget alerts" },
  { id: "destructive", label: "Danger", hint: "Delete buttons, errors" },
] as const;

export type ThemeToken = (typeof THEME_TOKENS)[number]["id"];

export type Palette = Record<ThemeToken, string>;

export type PaletteOverrides = Partial<Record<ThemeToken, string>>;

export const THEME_TOKEN_IDS = THEME_TOKENS.map((t) => t.id);

export const BASE_PALETTES: Record<ThemeMode, Palette> = {
  light: {
    primary: "#0f766e",
    background: "#f4f5f7",
    card: "#ffffff",
    fill: "#eceef2",
    foreground: "#14171c",
    mutedText: "#5c6370",
    border: "#e1e4ea",
    income: "#15803d",
    expense: "#c2410c",
    chartIncome: "#0a9b75",
    chartExpense: "#ea580c",
    warning: "#a16207",
    destructive: "#b91c1c",
  },
  dark: {
    primary: "#2dd4bf",
    background: "#0e1013",
    card: "#181b20",
    fill: "#262a31",
    foreground: "#eceef1",
    mutedText: "#979da8",
    border: "#383e48",
    income: "#6ee7a0",
    expense: "#fb923c",
    chartIncome: "#34d399",
    chartExpense: "#f97316",
    warning: "#fbbf24",
    destructive: "#f87171",
  },
  amoled: {
    primary: "#2dd4bf",
    background: "#000000",
    card: "#151518",
    fill: "#242428",
    foreground: "#f5f5f7",
    mutedText: "#a1a1aa",
    border: "#36363b",
    income: "#6ee7a0",
    expense: "#fb923c",
    chartIncome: "#34d399",
    chartExpense: "#f97316",
    warning: "#fbbf24",
    destructive: "#f87171",
  },
};

export const THEME_PRESETS = [
  { id: "teal", label: "Teal", light: "#0f766e", dark: "#2dd4bf" },
  { id: "emerald", label: "Emerald", light: "#047857", dark: "#34d399" },
  { id: "blue", label: "Blue", light: "#1d4ed8", dark: "#60a5fa" },
  { id: "indigo", label: "Indigo", light: "#4338ca", dark: "#8f99fa" },
  { id: "violet", label: "Violet", light: "#6d28d9", dark: "#a78bfa" },
  { id: "rose", label: "Rose", light: "#be123c", dark: "#fb7185" },
  { id: "amber", label: "Amber", light: "#b45309", dark: "#fbbf24" },
  { id: "slate", label: "Mono", light: "#334155", dark: "#cbd5e1" },
] as const;

export type ThemePresetId = (typeof THEME_PRESETS)[number]["id"];

export const DEFAULT_PRESET: ThemePresetId = "teal";

export type ThemeColors = {
  PRESET: string;
  LIGHT: PaletteOverrides;
  DARK: PaletteOverrides;
  AMOLED: PaletteOverrides;
};

export const MODE_LABEL: Record<ThemeMode, string> = {
  light: "Light",
  dark: "Dark",
  amoled: "AMOLED",
};

export const QR_COLORS = { fg: "#000000", bg: "#ffffff" } as const;
