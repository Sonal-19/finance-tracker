import { useColorScheme } from "react-native";

/** Base palette, matching the web's light/dark tokens (`styles.css`). */
export const Colors = {
  light: {
    background: "#f5f7f9",
    foreground: "#0f172a",
    card: "#ffffff",
    primary: "#0f766e",
    muted: "#5b6676",
    border: "#e2e8f0",
    income: "#0f766e",
    expense: "#c2410c",
    hero: "#0f766e",
    heroEnd: "#0b534d",
  },
  dark: {
    background: "#0b1015",
    foreground: "#e6edf3",
    card: "#121a21",
    primary: "#2dd4bf",
    muted: "#8b98a5",
    border: "#22303b",
    income: "#5eead4",
    expense: "#fb923c",
    hero: "#1c8376",
    heroEnd: "#145c53",
  },
} as const;

export type Palette = { [K in keyof (typeof Colors)["light"]]: string };

export function useColors(): Palette {
  return Colors[useColorScheme() === "dark" ? "dark" : "light"];
}
