import type { PaletteOverrides } from "$/lib/utils/theme-tokens";
import {
  getMaterialColors,
  isDynamicColorAvailable,
} from "@expo/ui/jetpack-compose";

export const materialYouAvailable = isDynamicColorAvailable;

const hex = (c: string) => c.slice(0, 7).toLowerCase();

export function materialYouColors(scheme: "light" | "dark") {
  if (!isDynamicColorAvailable) return null;
  const m = getMaterialColors({ scheme });
  const tokens: PaletteOverrides = {
    primary: hex(m.primary),
    background: hex(m.surface),
    card: hex(
      scheme === "dark" ? m.surfaceContainer : m.surfaceContainerLowest,
    ),
    fill: hex(m.surfaceContainerHigh),
    foreground: hex(m.onSurface),
    mutedText: hex(m.onSurfaceVariant),
    border: hex(m.outlineVariant),
    destructive: hex(m.error),
  };
  return {
    tokens,
    navBar: hex(m.surfaceContainer),
    accent: hex(m.secondaryContainer),
    accentText: hex(m.onSecondaryContainer),
  };
}
