import { Host, type MaterialColors } from "@expo/ui/jetpack-compose";
import type { ComponentProps } from "react";
import { type Palette, useColors } from "@/lib/theme";

/** `#rrggbb` → Compose's `#RRGGBBAA`. */
const rgba = (hex: string) =>
  `${hex.length === 7 ? hex : hex.slice(0, 7)}FF`.toUpperCase() as `#${string}`;

/** The app palette as Material 3 roles, so Compose menus, dialogs and
 * switches draw in the same colours as the React Native screens. */
function roles(c: Palette): Partial<MaterialColors> {
  return {
    primary: rgba(c.primary),
    onPrimary: rgba(c.onPrimary),
    secondaryContainer: rgba(c.accent),
    onSecondaryContainer: rgba(c.accentText),
    background: rgba(c.background),
    surface: rgba(c.background),
    onSurface: rgba(c.foreground),
    onSurfaceVariant: rgba(c.muted),
    surfaceContainerLowest: rgba(c.background),
    surfaceContainerLow: rgba(c.card),
    // Menus and dialogs sit on cards: one tone up so they stand out.
    surfaceContainer: rgba(c.surface),
    surfaceContainerHigh: rgba(c.surface),
    surfaceContainerHighest: rgba(c.surface),
    outline: rgba(c.muted),
    outlineVariant: rgba(c.border),
    error: rgba(c.destructive),
    onError: rgba(c.onDestructive),
  };
}

/**
 * A Compose `Host` themed with the app's colours (light/dark and palette).
 * With Material You on, the palette already is the wallpaper's.
 */
export function ThemedHost(props: ComponentProps<typeof Host>) {
  const c = useColors();
  return (
    <Host
      colorScheme={c.dark ? "dark" : "light"}
      colorOverrides={roles(c)}
      {...props}
    />
  );
}
