import { load } from "./load";

/** @platform android */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- no functions, only the views; check-native reads this shape
export type FtListModule = {
  // No functions: the module is its views.
};

export const FtList = load<FtListModule>("FtList");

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

export type LeadSpec = {
  glyph?: string;
  filled?: boolean;
  text?: string;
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
