import {
  getMaterialColors,
  isDynamicColorAvailable,
} from "@expo/ui/jetpack-compose";
import type { PaletteOverrides } from "$/lib/utils/theme";

/** Wallpaper colours (Material You) exist on Android 12+ only. */
export const materialYouAvailable = isDynamicColorAvailable;

/** Compose gives `#RRGGBBAA`; the theme maths wants `#rrggbb`. */
const hex = (c: string) => c.slice(0, 7).toLowerCase();

/**
 * Theme tokens from the wallpaper palette: accent, surfaces, text and
 * borders follow Material You; income/expense/warning keep the app's own
 * colours so money still reads the same. Read fresh on every call: the
 * palette changes when the wallpaper does (`useColors` re-runs on resume).
 */
export function materialYouColors(scheme: "light" | "dark") {
  if (!isDynamicColorAvailable) return null;
  const m = getMaterialColors({ scheme });
  const tokens: PaletteOverrides = {
    primary: hex(m.primary),
    background: hex(m.surface),
    card: hex(
      scheme === "dark" ? m.surfaceContainer : m.surfaceContainerLowest,
    ),
    foreground: hex(m.onSurface),
    mutedText: hex(m.onSurfaceVariant),
    border: hex(m.outlineVariant),
    destructive: hex(m.error),
  };
  return {
    tokens,
    navBar: hex(m.surfaceContainer),
    surface: hex(m.surfaceContainerHigh),
    accent: hex(m.secondaryContainer),
    accentText: hex(m.onSecondaryContainer),
  };
}
