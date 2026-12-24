import { onColor } from "$/lib/utils/color-math";
import { OWL_CLASSIC, OWL_MOTION as M } from "$/lib/utils/owl-mark";
import { useCallback, useEffect, useState } from "react";
import {
  type ColorValue,
  StyleSheet,
  Text,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { BRAND, OwlParts, seg, type Tone, useOwlColors } from "./owl-parts";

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

// Keep in step with `expo-splash-screen` in app.json.
const SPLASH_BG = "#0f766e";

const styles = StyleSheet.create({
  splash: { alignItems: "center", justifyContent: "center", zIndex: 1000 },
  center: { alignItems: "center", gap: 22 },
  word: { fontSize: 30, fontWeight: "800", letterSpacing: -0.5 },
});
