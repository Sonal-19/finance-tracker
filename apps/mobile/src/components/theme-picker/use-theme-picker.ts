import type { ThemeMode } from "$/lib/utils/theme-tokens";

import { materialYouAvailable } from "@/lib/material-you";
import { useRipple } from "@/lib/press";
import { useIsGuest } from "@/lib/session";
import { paletteFor, useColors, usePresetId, useThemeStore } from "@/lib/theme";

export function useThemePicker() {
  const c = useColors();
  const iconRipple = useRipple({ borderless: true });
  const ripple = useRipple();
  const guest = useIsGuest();
  const mode = useThemeStore((s) => s.mode);
  const systemDark = useThemeStore((s) => s.systemDark);
  const admin = useThemeStore((s) => s.admin);
  const user = useThemeStore((s) => s.user);
  const preset = usePresetId();
  const wallpaper = useThemeStore((s) => s.materialYou) && materialYouAvailable;
  const setStore = useThemeStore((s) => s.set);
  const custom = [user.LIGHT, user.DARK, user.AMOLED].some(
    (m) => Object.keys(m ?? {}).length > 0,
  );

  const previewOf = (m: ThemeMode) => paletteFor(m, admin, user);
  return {
    c,
    iconRipple,
    ripple,
    guest,
    mode,
    systemDark,
    admin,
    user,
    preset,
    wallpaper,
    setStore,
    custom,
    previewOf,
  };
}

export type ThemePickerState = ReturnType<typeof useThemePicker>;
