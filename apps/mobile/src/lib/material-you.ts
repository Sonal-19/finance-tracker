import type { PaletteOverrides } from "$/lib/utils/theme";

/** Wallpaper colours (Material You) exist on Android 12+ only. */
export const materialYouAvailable = false;

/** Theme tokens from the wallpaper palette; null where there is none. */
export function materialYouColors(_scheme: "light" | "dark"): {
  tokens: PaletteOverrides;
  navBar: string;
  surface: string;
  accent: string;
  accentText: string;
} | null {
  return null;
}
