import { withAlpha } from "$/lib/utils/theme";
import { useRef } from "react";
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

/** How far (pt) a finger may wander and still count as a tap. */
const TAP_SLOP = 10;

type PressEvent = {
  nativeEvent: { pageX: number; pageY: number };
  preventDefault?: () => void;
};

/**
 * Tells a tap from a drag that started on a row. React Native still sees
 * the lift as a press when a native gesture took the finger (the zoomed
 * screen's drag-down / edge-swipe close, a list's swipe actions, a scroll
 * that began on the row): a person screen being dragged closed then opened
 * the bill the finger started on. Spread `onPressIn`, then call
 * `moved(e)` in `onPress`: true when the finger went further than a tap.
 * Inside a `Link`, `e.preventDefault()` on a moved press skips the push.
 */
export function useTapGuard() {
  const down = useRef({ x: 0, y: 0 });
  return {
    onPressIn: (e: PressEvent) => {
      down.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
    },
    moved: (e: PressEvent) =>
      Math.abs(e.nativeEvent.pageX - down.current.x) > TAP_SLOP ||
      Math.abs(e.nativeEvent.pageY - down.current.y) > TAP_SLOP,
  };
}
