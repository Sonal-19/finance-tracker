import { LinearGradient } from "expo-linear-gradient";
import { useCallback, useEffect, useRef } from "react";
import { StyleSheet, Text } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { GLOW, type Rect } from "./geometry";

/** A turning rainbow rim around the photo while it's being read. */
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
        <LinearGradient
          colors={[...GLOW, GLOW[0]]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </Animated.View>
  );
}

/** A band of light running down the photo while it's read. */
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
      <LinearGradient
        colors={[
          "rgba(77,141,255,0)",
          "rgba(77,141,255,0.35)",
          "rgba(255,79,216,0.45)",
          "rgba(45,226,230,0.3)",
          "rgba(45,226,230,0)",
        ]}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

/** One word lighting up where it sits on the photo. */
export function WordBox(props: {
  box: readonly number[];
  color?: string;
  dim: boolean;
  delay: number;
}) {
  const [l, t, r, b] = props.box as [number, number, number, number];
  const on = useSharedValue(0);
  useEffect(() => {
    on.value = withDelay(props.delay, withTiming(1, { duration: 260 }));
  }, [on, props.delay]);
  const style = useAnimatedStyle(() => ({
    opacity: on.value * (props.dim ? 0.18 : 1),
    transform: [{ scale: 0.85 + 0.15 * on.value }],
  }));
  const hit = !!props.color;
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
          borderColor: hit ? props.color : "rgba(255,255,255,0.7)",
          backgroundColor: hit ? `${props.color}55` : "rgba(255,255,255,0.14)",
          borderWidth: hit ? 1.5 : StyleSheet.hairlineWidth,
        },
        style,
      ]}
    />
  );
}

/** A value lifting off the photo and landing in its field. */
export function Flight(props: {
  text: string;
  from: Rect;
  to: Rect;
  delay: number;
  onLand: () => void;
}) {
  const p = useSharedValue(0);
  const { from, to } = props;
  // Started once; a re-render mustn't restart (and so cancel) the flight.
  const land = useRef(props.onLand);
  land.current = props.onLand;
  const onLand = useCallback(() => land.current(), []);
  useEffect(() => {
    p.value = withDelay(
      props.delay,
      withTiming(
        1,
        { duration: 720, easing: Easing.bezier(0.2, 0.8, 0.2, 1) },
        (done) => {
          if (done) scheduleOnRN(onLand);
        },
      ),
    );
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const style = useAnimatedStyle(() => {
    const k = p.value;
    const s0 = Math.min(1.2, from.h / Math.max(to.h * 0.6, 1));
    return {
      transform: [
        { translateX: from.x + (to.x - from.x) * k },
        {
          translateY: from.y + (to.y - from.y) * k - Math.sin(Math.PI * k) * 70,
        },
        { scale: s0 + (1 - s0) * k },
      ],
      opacity: k < 0.9 ? 1 : (1 - k) / 0.1,
    };
  });
  return (
    <Animated.View pointerEvents="none" style={[styles.flight, style]}>
      <LinearGradient
        colors={[GLOW[0], GLOW[1], GLOW[2]]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.flightPill}
      >
        <Text style={styles.flightText} numberOfLines={1}>
          {props.text}
        </Text>
      </LinearGradient>
    </Animated.View>
  );
}

/** A field that stays hidden until its value lands (pops in). */
export function Landing(props: {
  on: boolean;
  reduce: boolean;
  children: React.ReactNode;
}) {
  const v = useSharedValue(0);
  useEffect(() => {
    if (props.on)
      v.value = props.reduce
        ? withTiming(1, { duration: 200 })
        : withSpring(1, { damping: 12, stiffness: 220 });
  }, [props.on, props.reduce, v]);
  const style = useAnimatedStyle(() => ({
    opacity: v.value,
    transform: [{ scale: 0.92 + 0.08 * v.value }],
  }));
  return <Animated.View style={style}>{props.children}</Animated.View>;
}

const styles = StyleSheet.create({
  rim: {
    position: "absolute",
    left: -3,
    right: -3,
    top: -3,
    bottom: -3,
    borderRadius: 20,
    overflow: "hidden",
    boxShadow: "0 0 28px rgba(163,92,255,0.75)",
    alignItems: "center",
    justifyContent: "center",
  },
  rimSpin: { width: "220%", aspectRatio: 1 },
  sweep: { position: "absolute", left: 0, right: 0, height: "22%" },
  word: { position: "absolute", borderRadius: 3 },
  flight: {
    position: "absolute",
    left: 0,
    top: 0,
    transformOrigin: "left top",
  },
  flightPill: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5 },
  flightText: { color: "#fff", fontSize: 18, fontWeight: "800" },
});
