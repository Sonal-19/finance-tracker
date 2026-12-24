import type { PaletteOverrides } from "$/lib/utils/theme-tokens";

export const materialYouAvailable = false;

export function materialYouColors(_scheme: "light" | "dark"): {
  tokens: PaletteOverrides;
  navBar: string;
  accent: string;
  accentText: string;
} | null {
  return null;
}
