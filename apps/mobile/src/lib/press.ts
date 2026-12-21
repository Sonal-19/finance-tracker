import { withAlpha } from "$/lib/utils/theme";
import type { PressableAndroidRippleConfig, ViewStyle } from "react-native";

import { ANDROID } from "@/lib/platform";
import { useColors } from "@/lib/theme";

/**
 * Touch feedback that matches each phone. Android: the Material ripple
 * (the foreground colour at 12%, Material 3's pressed state layer), drawn
 * over the content so it shows on rows that fill their own background, and
 * clipped by a parent with `overflow: "hidden"` (rounded cards). iPhone:
 * no ripple; the row fades or tints with `pressedStyle`.
 *
 * Use both on a Pressable:
 * `android_ripple={ripple}` and `style={({ pressed }) => [..., pressedStyle(pressed)]}`.
 */
export function useRipple(
  opts: { borderless?: boolean; radius?: number; color?: string } = {},
): PressableAndroidRippleConfig | undefined {
  const c = useColors();
  if (!ANDROID) return undefined;
  return {
    color: opts.color ?? withAlpha(c.foreground, 0.12),
    borderless: opts.borderless ?? false,
    radius: opts.radius,
    foreground: true,
  };
}

/** The iPhone's pressed look (a fade); nothing on Android, which ripples. */
export function pressedStyle(
  pressed: boolean,
  opacity = 0.6,
): ViewStyle | null {
  return pressed && !ANDROID ? { opacity } : null;
}

/** Keeps the ripple inside a rounded Pressable's corners (Android only, so
 * iPhone shadows aren't clipped). */
export const rippleClip: ViewStyle | null = ANDROID
  ? { overflow: "hidden" }
  : null;
