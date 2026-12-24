import { useMemo } from "react";
import Animated, {
  type SharedValue,
  useAnimatedStyle,
} from "react-native-reanimated";

import { clamp } from "./crop-fx-math";
import { styles } from "./crop-fx-parts.styles";
import { GLOW } from "./geometry";

const SPARKS = 7;

export function Corner(props: {
  i: number;
  corners: SharedValue<number[]>;
  scale: SharedValue<number>;
  outline: SharedValue<number>;
}) {
  const { i, corners, scale, outline } = props;
  const style = useAnimatedStyle(() => ({
    opacity: clamp(scale.value) * clamp(outline.value),
    transform: [
      { translateX: corners.value[i * 2]! - 7 },
      { translateY: corners.value[i * 2 + 1]! - 7 },
      { scale: Math.max(0, scale.value) },
    ],
  }));
  return (
    <Animated.View
      style={[
        styles.dot,
        {
          borderColor: GLOW[i]!,
          boxShadow: `0 0 12px ${GLOW[i]!}`,
        },
        style,
      ]}
    />
  );
}

const jitter = (k: number, salt: number) => {
  const x = Math.sin(k * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

export function Sparks(props: {
  x: number;
  y: number;
  p: SharedValue<number>;
}) {
  const specks = useMemo(
    () =>
      Array.from({ length: SPARKS }, (_, k) => ({
        a: (k / SPARKS) * Math.PI * 2 + jitter(k, 1) * 0.7,
        d: 18 + jitter(k, 2) * 26,
        s: 2.5 + jitter(k, 3) * 3,
        c: GLOW[Math.floor(jitter(k, 4) * GLOW.length)]!,
      })),
    [],
  );
  return (
    <>
      {specks.map((sp, k) => (
        <Speck key={k} {...sp} x={props.x} y={props.y} p={props.p} />
      ))}
    </>
  );
}

function Speck(props: {
  a: number;
  d: number;
  s: number;
  c: string;
  x: number;
  y: number;
  p: SharedValue<number>;
}) {
  const { a, d, s, x, y, p } = props;
  const style = useAnimatedStyle(() => {
    const t = p.value;
    return {
      opacity: t > 0 && t < 1 ? 1 - t : 0,
      transform: [
        { translateX: x + Math.cos(a) * d * t - s / 2 },
        { translateY: y + Math.sin(a) * d * t + 14 * t * t - s / 2 },
        { scale: 1 - 0.5 * t },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        styles.speck,
        {
          width: s,
          height: s,
          borderRadius: s,
          backgroundColor: props.c,
          boxShadow: `0 0 6px ${props.c}`,
        },
        style,
      ]}
    />
  );
}
