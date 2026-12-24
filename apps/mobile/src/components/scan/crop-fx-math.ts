import Animated, {
  Easing,
  type SharedValue,
  withTiming,
} from "react-native-reanimated";
import { Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { haptic } from "@/lib/haptics";

export const APath = Animated.createAnimatedComponent(Path);

export const clamp = (v: number, lo = 0, hi = 1) => {
  "worklet";
  return Math.min(hi, Math.max(lo, v));
};

export const outBack = (t: number, c: number) => {
  "worklet";
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
};

export function matrixFor(w: number, h: number, P: number[]) {
  "worklet";
  const x0 = P[0]!;
  const y0 = P[1]!;
  const x1 = P[2]!;
  const y1 = P[3]!;
  const x2 = P[4]!;
  const y2 = P[5]!;
  const x3 = P[6]!;
  const y3 = P[7]!;
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;
  let g = 0;
  let hh = 0;
  const den = dx1 * dy2 - dx2 * dy1;
  if ((Math.abs(dx3) > 1e-9 || Math.abs(dy3) > 1e-9) && Math.abs(den) > 1e-12) {
    g = (dx3 * dy2 - dx2 * dy3) / den;
    hh = (dx1 * dy3 - dx3 * dy1) / den;
  }
  const a = x1 - x0 + g * x1;
  const b = x3 - x0 + hh * x3;
  const d = y1 - y0 + g * y1;
  const e = y3 - y0 + hh * y3;
  return [
    a / w,
    d / w,
    0,
    g / w,
    b / h,
    e / h,
    0,
    hh / h,
    0,
    0,
    1,
    0,
    x0,
    y0,
    0,
    1,
  ];
}

export function quadPath(c: number[]) {
  "worklet";
  return `M${c[0]} ${c[1]} L${c[2]} ${c[3]} L${c[4]} ${c[5]} L${c[6]} ${c[7]} Z`;
}

export function perimeter(c: number[]) {
  "worklet";
  let total = 0;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    total += Math.hypot(c[j * 2]! - c[i * 2]!, c[j * 2 + 1]! - c[i * 2 + 1]!);
  }
  return total;
}

export function along(c: number[], k: number) {
  "worklet";
  let rest = perimeter(c) * k;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const len = Math.hypot(
      c[j * 2]! - c[i * 2]!,
      c[j * 2 + 1]! - c[i * 2 + 1]!,
    );
    if (rest <= len || i === 3) {
      const t = len ? clamp(rest / len) : 0;
      return [
        c[i * 2]! + (c[j * 2]! - c[i * 2]!) * t,
        c[i * 2 + 1]! + (c[j * 2 + 1]! - c[i * 2 + 1]!) * t,
      ];
    }
    rest -= len;
  }
  return [c[0]!, c[1]!];
}

export const tween = (
  sv: SharedValue<number>,
  value: number,
  ms: number,
  easing: (t: number) => number = Easing.linear,
) =>
  new Promise<void>((resolve) => {
    sv.set(
      withTiming(value, { duration: ms, easing }, () => {
        scheduleOnRN(resolve);
      }),
    );
  });

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const pop = () => haptic("select");
