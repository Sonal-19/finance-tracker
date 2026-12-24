import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { gradient } from "@/lib/gradient";

import { HOP_MS, HOP_STAGGER } from "./flight";
import { styles } from "./flight.styles";
import { GLOW } from "./geometry";

export function GlowRim(props: {
  on: boolean;
  fast: boolean;
  reduce: boolean;
}) {
  const spin = useSharedValue(0);
  const glow = useSharedValue(0);
  useEffect(() => {
    glow.value = withTiming(props.on ? 1 : 0, { duration: 500 });
    if (props.reduce || !props.on) return;
    spin.value = 0;
    spin.value = withRepeat(
      withTiming(360, {
        duration: props.fast ? 1800 : 3600,
        easing: Easing.linear,
      }),
      -1,
    );
  }, [props.on, props.fast, props.reduce, spin, glow]);
  const spinStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spin.value}deg` }],
  }));
  const wrap = useAnimatedStyle(() => ({ opacity: glow.value }));
  return (
    <Animated.View style={[styles.rim, wrap]} pointerEvents="none">
      <Animated.View style={[styles.rimSpin, spinStyle]}>
        <View style={[StyleSheet.absoluteFill, gradient([...GLOW, GLOW[0]])]} />
      </Animated.View>
    </Animated.View>
  );
}

export function Sweep() {
  const y = useSharedValue(-0.3);
  useEffect(() => {
    y.value = withRepeat(
      withTiming(1.1, { duration: 1400, easing: Easing.inOut(Easing.quad) }),
      -1,
    );
  }, [y]);
  const style = useAnimatedStyle(() => ({ top: `${y.value * 100}%` }));
  return (
    <Animated.View style={[styles.sweep, style]} pointerEvents="none">
      <View
        style={[
          StyleSheet.absoluteFill,
          gradient(
            [
              "rgba(77,141,255,0)",
              "rgba(77,141,255,0.35)",
              "rgba(255,79,216,0.45)",
              "rgba(45,226,230,0.3)",
              "rgba(45,226,230,0)",
            ],
            "to bottom",
          ),
        ]}
      />
    </Animated.View>
  );
}

export function WordGlow(props: {
  box: readonly number[];
  hue: string;
  color?: string;
  group: number;
  delay: number;
  keep?: boolean;
  clock: SharedValue<number>;
  dim: SharedValue<number>;
  hop: SharedValue<number>;
}) {
  const [l, t, r, b] = props.box as [number, number, number, number];
  const { delay, group, clock, dim, hop } = props;
  const keep = props.keep ? 0.4 : 0.8;
  const field = group >= 0;
  const style = useAnimatedStyle(() => {
    const since = clock.value - delay;
    const lit = Math.min(1, Math.max(0, since / 240));
    const flash = Math.max(0, 1 - Math.abs(since - 140) / 280);
    const k = field
      ? Math.min(1, Math.max(0, (hop.value - group * HOP_STAGGER) / HOP_MS))
      : 0;
    const jump = Math.sin(Math.PI * k);
    return {
      opacity: field
        ? lit
        : lit * (0.55 + 0.45 * flash) * (1 - keep * dim.value),
      transform: [
        { translateY: -10 * jump },
        { scale: 0.85 + 0.15 * lit + 0.08 * flash + 0.35 * jump },
      ],
    };
  });
  const tint = props.color ?? props.hue;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.word,
        {
          left: `${l * 100}%`,
          top: `${t * 100}%`,
          width: `${(r - l) * 100}%`,
          height: `${(b - t) * 100}%`,
          borderColor: field ? tint : `${tint}aa`,
          backgroundColor: `${tint}${field ? "55" : "30"}`,
          borderWidth: field ? 1.5 : StyleSheet.hairlineWidth,
        },
        field && { boxShadow: `0 0 10px ${tint}` },
        style,
      ]}
    />
  );
}
