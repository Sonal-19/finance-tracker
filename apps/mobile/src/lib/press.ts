import { withAlpha } from "$/lib/utils/color-math";
import { useRef } from "react";
import type { PressableAndroidRippleConfig, ViewStyle } from "react-native";

import { ANDROID } from "@/lib/platform";
import { useColors } from "@/lib/theme";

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

export function pressedStyle(
  pressed: boolean,
  opacity = 0.6,
): ViewStyle | null {
  return pressed && !ANDROID ? { opacity } : null;
}

export const rippleClip: ViewStyle | null = ANDROID
  ? { overflow: "hidden" }
  : null;

const TAP_SLOP = 10;

type PressEvent = {
  nativeEvent: { pageX: number; pageY: number };
  preventDefault?: () => void;
};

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
