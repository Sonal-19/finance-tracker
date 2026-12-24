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
import { StyleSheet, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  type SharedValue,
  useAnimatedStyle,
} from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import { useColors } from "@/lib/theme";

const { x: VX, y: VY, w: VW, h: VH } = OWL_BOX;

const at = (x: number, y: number) =>
  `${((x - VX) / VW) * 100}% ${((y - VY) / VH) * 100}%`;

type Mode = "intro" | "loop";

export type Tone = "brand" | "theme";

type Colors = {
  head: string;
  face: string;
  beak: string;
  tally: string;
  hole: string;
};

export function seg(t: number, start: number, dur: number) {
  "worklet";
  return Math.min(1, Math.max(0, (t - start) / dur));
}

function backOut(p: number, s: number) {
  "worklet";
  const x = p - 1;
  return 1 + (s + 1) * x * x * x + s * x * x;
}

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

export function OwlParts({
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

export const BRAND: Colors = {
  head: OWL_CLASSIC.head,
  face: OWL_CLASSIC.face,
  beak: OWL_CLASSIC.beak,
  tally: OWL_CLASSIC.tally,
  hole: OWL_CLASSIC.hole,
};

export function useOwlColors(tone: Tone): Colors {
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
