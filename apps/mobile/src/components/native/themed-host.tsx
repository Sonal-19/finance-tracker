import { Host, type MaterialColors } from "@expo/ui/jetpack-compose";
import type { ComponentProps } from "react";

import { type Palette, useColors } from "@/lib/theme";

/** `#rrggbb` → Compose's `#RRGGBBAA`. */
const rgba = (hex: string) =>
  `${hex.length === 7 ? hex : hex.slice(0, 7)}FF`.toUpperCase() as `#${string}`;

/** `fg` laid over `bg` at `amount` (0–1), as `#rrggbb`. */
function tint(fg: string, bg: string, amount: number) {
  const ch = (hex: string, i: number) =>
    Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2]
    .map((i) =>
      Math.round(ch(fg, i) * amount + ch(bg, i) * (1 - amount))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** A soft tint of the palette's primary, for selected items. */
const selectedFill = (c: Palette) =>
  rgba(tint(c.primary, c.surface, c.dark ? 0.32 : 0.16));
const selectedText = (c: Palette) => rgba(c.dark ? c.foreground : c.primary);

/** Colours for `SelectableDropdownMenuItem`: Compose picks its selected fill
 * from another role (pink on some palettes), so name it outright. */
export function selectedItemColors(c: Palette) {
  return {
    selectedContainerColor: selectedFill(c),
    selectedTextColor: selectedText(c),
    selectedLeadingIconColor: selectedText(c),
    selectedTrailingContentColor: selectedText(c),
  };
}

/** The app palette as Material 3 roles, so Compose menus, dialogs and
 * switches draw in the same colours as the React Native screens. */
function roles(c: Palette): Partial<MaterialColors> {
  return {
    primary: rgba(c.primary),
    onPrimary: rgba(c.onPrimary),
    // Selected chips/segments: the palette's own primary tint (not the
    // theme's --accent, which can be another hue entirely).
    secondaryContainer: selectedFill(c),
    onSecondaryContainer: selectedText(c),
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
