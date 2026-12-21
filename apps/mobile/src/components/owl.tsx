import {
  OWL_BEAK,
  OWL_BOX,
  OWL_CLASSIC,
  OWL_EYE_R,
  OWL_EYES,
  OWL_FACE,
  OWL_FEET,
  OWL_HEAD,
  OWL_HOLE,
  OWL_MOTION as M,
  OWL_TALLY_X,
  OWL_VIEWBOX,
} from "$/lib/utils/owl-mark";
import { onColor } from "$/lib/utils/theme";
// The animated SpentOwl owl ("Count it in"), the twin of the web's
// `lib/owl-anim.ts`: shapes and timings from `$/lib/utils/owl-mark`.
//   <OwlSplash ready />  plays once at launch over the native splash, then goes.
//   <OwlLoader />        the loop for anything bigger than a button.
// Each part is its own layer (an Animated.View over a full-size Svg with the
// same viewBox), so every move is a plain view transform on the UI thread.
import { useCallback, useEffect, useState } from "react";
import {
  type ColorValue,
  StyleSheet,
  Text,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  type SharedValue,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { useColors } from "@/lib/theme";

const { x: VX, y: VY, w: VW, h: VH } = OWL_BOX;
/** A viewBox point as a transform origin of a full-size layer. */
const at = (x: number, y: number) =>
  `${((x - VX) / VW) * 100}% ${((y - VY) / VH) * 100}%`;

type Mode = "intro" | "loop";
type Tone = "brand" | "theme";
type Colors = {
  head: string;
  face: string;
  beak: string;
  tally: string;
  hole: string;
};

/** 0→1 through one step of the timeline. */
function seg(t: number, start: number, dur: number) {
  "worklet";
  return Math.min(1, Math.max(0, (t - start) / dur));
}
/** Ease out with an overshoot of `s` (like CSS's springy cubic-beziers). */
function backOut(p: number, s: number) {
  "worklet";
  const x = p - 1;
  return 1 + (s + 1) * x * x * x + s * x * x;
}

/** One part of the owl, drawn over the whole box. */
function Layer({
  style,
  children,
}: {
  style?: ViewStyle | ReturnType<typeof useAnimatedStyle>;
  children: React.ReactNode;
}) {
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, style]}
    >
      <Svg width="100%" height="100%" viewBox={OWL_VIEWBOX}>
        {children}
      </Svg>
    </Animated.View>
  );
}

function Eye({
  i,
  eyeAt,
  t,
  mode,
  unit,
  hole,
}: {
  i: number;
  eyeAt: { x: number; y: number };
  t: SharedValue<number>;
  mode: Mode;
  unit: number;
  hole: string;
}) {
  const { x, y } = eyeAt;
  const eye = useAnimatedStyle(() => {
    const v = t.value;
    if (mode === "loop") {
      const p = (v / M.loopMs - i * 0.12 + 1) % 1;
      const q = v / M.loopMs;
      return {
        transform: [
          {
            scaleX: interpolate(
              p,
              [0, 0.04, 0.14, 0.24, 1],
              [1, 1, 0.05, 1, 1],
            ),
          },
          {
            scaleY: interpolate(
              q,
              [0, 0.62, 0.67, 0.72, 1],
              [1, 1, 0.08, 1, 1],
            ),
          },
        ],
      };
    }
    // Drop in, spinning like a tossed coin, with one small bounce; later a blink.
    const p = seg(v, i * M.dropStaggerMs, M.dropMs);
    const fall = Easing.in(Easing.quad)(Math.min(1, p / 0.7));
    const dy =
      p < 0.7 ? -560 * (1 - fall) : interpolate(p, [0.7, 0.82, 1], [0, -34, 0]);
    const b = seg(v, M.blinkAtMs, M.blinkMs);
    return {
      opacity: interpolate(p, [0, 0.15], [0, 1], Extrapolation.CLAMP),
      transform: [
        { translateY: dy * unit },
        {
          scaleX: interpolate(
            p,
            [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 1],
            [1, 0.06, 1, 0.06, 1, 0.06, 1, 1],
          ),
        },
        { scaleY: interpolate(b, [0, 0.5, 1], [1, 0.08, 1]) },
      ],
    };
  });
  const twist = useAnimatedStyle(() => {
    if (mode === "loop") return {};
    const p = backOut(seg(t.value, M.dropMs - 40, 260), 1.6);
    return { transform: [{ rotate: `${-90 + 90 * p}deg` }] };
  });
  const origin = { transformOrigin: at(x, y) };
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, origin, eye]}
    >
      <Svg width="100%" height="100%" viewBox={OWL_VIEWBOX}>
        <Defs>
          <LinearGradient id={`coin${i}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={OWL_CLASSIC.coin[0]} />
            <Stop offset="1" stopColor={OWL_CLASSIC.coin[1]} />
          </LinearGradient>
        </Defs>
        <Path
          d={`M ${x - OWL_EYE_R} ${y} a ${OWL_EYE_R} ${OWL_EYE_R} 0 1 0 ${OWL_EYE_R * 2} 0 a ${OWL_EYE_R} ${OWL_EYE_R} 0 1 0 ${-OWL_EYE_R * 2} 0 Z`}
          fill={`url(#coin${i})`}
          stroke={OWL_CLASSIC.rim}
          strokeWidth={10}
        />
        <Path
          d={`M ${x - OWL_EYE_R + 22} ${y} a ${OWL_EYE_R - 22} ${OWL_EYE_R - 22} 0 1 0 ${(OWL_EYE_R - 22) * 2} 0 a ${OWL_EYE_R - 22} ${OWL_EYE_R - 22} 0 1 0 ${-(OWL_EYE_R - 22) * 2} 0 Z`}
          fill="none"
          stroke={OWL_CLASSIC.rim}
          strokeWidth={6}
          opacity={0.45}
        />
      </Svg>
      <Layer style={[origin, twist] as unknown as ViewStyle}>
        <Rect
          x={x - OWL_HOLE / 2}
          y={y - OWL_HOLE / 2}
          width={OWL_HOLE}
          height={OWL_HOLE}
          rx={10}
          fill={hole}
        />
      </Layer>
    </Animated.View>
  );
}

function Tally({
  i,
  x,
  t,
  mode,
  color,
}: {
  i: number;
  x: number;
  t: SharedValue<number>;
  mode: Mode;
  color: string;
}) {
  const style = useAnimatedStyle(() => {
    if (mode === "loop") {
      const p = t.value / M.loopMs;
      const a = 0.06 + i * 0.12;
      return {
        opacity: interpolate(p, [0.78, 0.92], [1, 0], Extrapolation.CLAMP),
        transform: [
          {
            scaleY: interpolate(p, [a, a + 0.1], [0, 1], Extrapolation.CLAMP),
          },
        ],
      };
    }
    const p = Easing.out(Easing.quad)(
      seg(t.value, M.tallyAtMs + i * M.tallyStepMs, 170),
    );
    return { transform: [{ scaleY: p }] };
  });
  return (
    <Layer
      style={[{ transformOrigin: at(x, 764) }, style] as unknown as ViewStyle}
    >
      <Path
        d={`M ${x} 764 L ${x} 806`}
        stroke={color}
        strokeWidth={18}
        strokeLinecap="round"
      />
    </Layer>
  );
}

/** The owl, animated. `t` is the clock in ms (intro: 0 → introMs; loop: 0 → loopMs, repeating). */
function OwlParts({
  t,
  mode,
  size,
  colors,
}: {
  t: SharedValue<number>;
  mode: Mode;
  size: number;
  colors: Colors;
}) {
  const unit = size / VW;
  const bob = useAnimatedStyle(() => {
    if (mode !== "loop") return {};
    const p = t.value / M.loopMs;
    return {
      transform: [{ translateY: -8 * (1 - Math.cos(2 * Math.PI * p)) * unit }],
    };
  });
  const body = useAnimatedStyle(() => {
    if (mode === "loop") return {};
    const p = seg(t.value, M.growAtMs, M.growMs);
    return {
      opacity: interpolate(p, [0, 0.4], [0, 1], Extrapolation.CLAMP),
      transform: [{ scale: 0.25 + 0.75 * backOut(p, 1.4) }],
    };
  });
  const beak = useAnimatedStyle(() => {
    if (mode === "loop") return {};
    return {
      transform: [{ scale: backOut(seg(t.value, M.beakAtMs, 300), 2) }],
    };
  });
  return (
    <Animated.View style={[{ width: size, height: (size * VH) / VW }, bob]}>
      <Layer
        style={
          [{ transformOrigin: at(512, 850) }, body] as unknown as ViewStyle
        }
      >
        <Path
          d={OWL_FEET}
          stroke={colors.beak}
          strokeWidth={16}
          strokeLinecap="round"
          fill="none"
        />
        <Path d={OWL_HEAD} fill={colors.head} />
        <Path d={OWL_FACE} fill={colors.face} />
      </Layer>
      {OWL_TALLY_X.map((x, i) => (
        <Tally key={x} i={i} x={x} t={t} mode={mode} color={colors.tally} />
      ))}
      {OWL_EYES.map((e, i) => (
        <Eye
          key={e.x}
          i={i}
          eyeAt={e}
          t={t}
          mode={mode}
          unit={unit}
          hole={colors.hole}
        />
      ))}
      <Layer
        style={
          [{ transformOrigin: at(512, 666) }, beak] as unknown as ViewStyle
        }
      >
        <Path
          d={OWL_BEAK}
          fill={colors.beak}
          stroke={colors.beak}
          strokeWidth={8}
          strokeLinejoin="round"
        />
      </Layer>
    </Animated.View>
  );
}

const BRAND: Colors = {
  head: OWL_CLASSIC.head,
  face: OWL_CLASSIC.face,
  beak: OWL_CLASSIC.beak,
  tally: OWL_CLASSIC.tally,
  hole: OWL_CLASSIC.hole,
};

function useOwlColors(tone: Tone): Colors {
  const c = useColors();
  if (tone === "brand") return BRAND;
  return {
    head: c.primary,
    face: c.accent,
    beak: c.chartExpense,
    tally: c.onPrimary,
    hole: OWL_CLASSIC.hole,
  };
}

/** The looping owl loader (coin eyes flip, tally marks count). */
export function OwlLoader({
  size = 56,
  tone = "theme",
  style,
}: {
  size?: number;
  tone?: Tone;
  style?: ViewStyle;
}) {
  const reduce = useReducedMotion();
  // Reduced motion: the finished owl, breathing.
  const t = useSharedValue(reduce ? M.introMs : 0);
  const pulse = useSharedValue(1);
  const colors = useOwlColors(tone);
  useEffect(() => {
    if (reduce) {
      pulse.value = withRepeat(withTiming(0.55, { duration: 1400 }), -1, true);
      return;
    }
    t.value = withRepeat(
      withTiming(M.loopMs, { duration: M.loopMs, easing: Easing.linear }),
      -1,
    );
  }, [reduce, t, pulse]);
  const fade = useAnimatedStyle(() => ({ opacity: pulse.value }));
  return (
    <Animated.View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading"
      style={[{ alignSelf: "center" }, style, fade]}
    >
      <OwlParts
        t={t}
        mode={reduce ? "intro" : "loop"}
        size={size}
        colors={colors}
      />
    </Animated.View>
  );
}

/** Launch: the native splash's colour (it has no picture, so nothing jumps),
 * the intro once `ready`, then it fades away and unmounts. The app renders
 * underneath meanwhile.
 *
 * The clock moves by frames, not wall time: the first second after launch
 * the main thread is busy mounting the app, and a timed animation skipped
 * straight to the end. Here a stalled frame just pauses the owl. */
export function OwlSplash({ ready }: { ready: boolean }) {
  const reduce = useReducedMotion();
  const bg = SPLASH_BG;
  const t = useSharedValue(0);
  const out = useSharedValue(0);
  const [gone, setGone] = useState(false);
  const leave = useCallback(() => setGone(true), []);
  const clock = useFrameCallback((f) => {
    if (out.value > 0) return;
    const dt = Math.min(f.timeSincePreviousFrame ?? 16, 20);
    t.value = Math.min(M.introMs, t.value + dt);
    if (t.value >= M.introMs)
      out.value = withTiming(
        1,
        { duration: 320, easing: Easing.bezier(0.4, 0, 0.2, 1) },
        (done) => {
          if (done) scheduleOnRN(leave);
        },
      );
  }, false);
  useEffect(() => {
    if (!ready) return;
    if (reduce) {
      out.set(
        withTiming(1, { duration: 250 }, (done) => {
          if (done) scheduleOnRN(leave);
        }),
      );
      return;
    }
    clock.setActive(true);
    return () => clock.setActive(false);
  }, [ready, reduce, clock, out, leave]);
  const screen = useAnimatedStyle(() => ({ opacity: 1 - out.value }));
  const inner = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + 0.12 * out.value }],
  }));
  const word = useAnimatedStyle(() => {
    const p = Easing.out(Easing.cubic)(seg(t.value, M.tallyAtMs, 420));
    return { opacity: p, transform: [{ translateY: 10 * (1 - p) }] };
  });
  if (gone) return null;
  const ink: ColorValue = onColor(bg);
  return (
    <Animated.View
      pointerEvents={ready ? "none" : "auto"}
      accessibilityLabel="Opening SpentOwl"
      style={[
        StyleSheet.absoluteFill,
        styles.splash,
        { backgroundColor: bg },
        screen,
      ]}
    >
      {reduce ? null : (
        <Animated.View style={[styles.center, inner]}>
          <OwlParts t={t} mode="intro" size={132} colors={BRAND} />
          <Animated.View style={word}>
            <Text style={[styles.word, { color: ink }]}>
              Spent<Text style={{ color: OWL_CLASSIC.coin[0] }}>Owl</Text>
            </Text>
          </Animated.View>
        </Animated.View>
      )}
    </Animated.View>
  );
}

/** Keep in step with `expo-splash-screen` in app.json (one colour in light and
 * dark: the app may switch its own scheme at launch, which would show a seam). */
const SPLASH_BG = "#0f766e";

const styles = StyleSheet.create({
  splash: { alignItems: "center", justifyContent: "center", zIndex: 1000 },
  center: { alignItems: "center", gap: 22 },
  word: { fontSize: 30, fontWeight: "800", letterSpacing: -0.5 },
});
