import { Host, type MaterialColors } from "@expo/ui/jetpack-compose";
import type { ComponentProps } from "react";

import { type Palette, useColors } from "@/lib/theme";

const rgba = (hex: string) =>
  `${hex.length === 7 ? hex : hex.slice(0, 7)}FF`.toUpperCase() as `#${string}`;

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

const selectedFill = (c: Palette) =>
  rgba(tint(c.primary, c.surface, c.dark ? 0.32 : 0.16));
const selectedText = (c: Palette) => rgba(c.dark ? c.foreground : c.primary);

export function selectedItemColors(c: Palette) {
  return {
    selectedContainerColor: selectedFill(c),
    selectedTextColor: selectedText(c),
    selectedLeadingIconColor: selectedText(c),
    selectedTrailingContentColor: selectedText(c),
  };
}

function roles(c: Palette): Partial<MaterialColors> {
  return {
    primary: rgba(c.primary),
    onPrimary: rgba(c.onPrimary),
    secondaryContainer: selectedFill(c),
    onSecondaryContainer: selectedText(c),
    background: rgba(c.background),
    surface: rgba(c.background),
    onSurface: rgba(c.foreground),
    onSurfaceVariant: rgba(c.muted),
    surfaceContainerLowest: rgba(c.background),
    surfaceContainerLow: rgba(c.card),
    surfaceContainer: rgba(c.surface),
    surfaceContainerHigh: rgba(c.surface),
    surfaceContainerHighest: rgba(c.surface),
    outline: rgba(c.muted),
    outlineVariant: rgba(c.border),
    error: rgba(c.destructive),
    onError: rgba(c.onDestructive),
  };
}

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
