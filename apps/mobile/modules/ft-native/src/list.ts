import { load } from "./load";

/** android/…/list: only native views (`ListHostView`, `RowView`, used
 * through `requireNativeView` in components/native/rows.android.tsx).
 * @platform android */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- no functions, only the views; check-native reads this shape
export type FtListModule = {
  // No functions: the module is its views.
};

export const FtList = load<FtListModule>("FtList");

/** The app palette the rows are drawn in. */
export type ListPalette = {
  dark: boolean;
  card: string;
  surface: string;
  foreground: string;
  muted: string;
  primary: string;
  onPrimary: string;
  accent: string;
  accentText: string;
  destructive: string;
};

/** Colours are hex. Glyphs are characters of the icon font (`glyphFor`). */
export type LeadSpec = {
  glyph?: string;
  filled?: boolean;
  /** Initials or an emoji. */
  text?: string;
  /** Text size against the circle's. */
  textScale?: number;
  photo?: string;
  photoHeaders?: Record<string, string>;
  background?: string;
  tint?: string;
  size?: number;
  mark?: string;
  dot?: string;
};

export type ActionSpec = {
  key: string;
  label: string;
  glyph?: string;
  destructive?: boolean;
  background?: string;
  tint?: string;
};

/** One row (Specs.kt `RowSpec`). */
export type RowSpec = {
  title: string;
  titleColor?: string;
  bold?: boolean;
  subtitle?: string;
  subtitleColor?: string;
  subtitleLines?: number;
  lead?: LeadSpec;
  value?: {
    text?: string;
    color?: string;
    strong?: boolean;
    glyphs?: string;
    count?: string;
  };
  toggle?: { on: boolean; enabled: boolean };
  meter?: { progress: number; color: string };
  dim?: boolean;
  pressable?: boolean;
  holdable?: boolean;
  menu?: ActionSpec[];
  swipeStart?: ActionSpec;
  swipeEnd?: ActionSpec;
};
