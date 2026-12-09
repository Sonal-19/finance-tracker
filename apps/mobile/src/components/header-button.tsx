import type { SFSymbol } from "expo-symbols";
import { type ReactNode, useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { GLOW } from "@/components/scan/geometry";
import { SymbolView } from "@/components/symbol";
import { gradient } from "@/lib/gradient";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

/**
 * One size for every round button beside a screen's big title (Home,
 * Transactions): the circle, the glyph in it (`SymbolView` box) and the
 * same glyph drawn by a SwiftUI menu (`PickMenu`, a font size, which draws
 * a symbol smaller than a `SymbolView` box of the same number). Change
 * them here, never per screen.
 */
export const HEADER_BUTTON = { size: 42, icon: 22, menuFont: 20 } as const;

/** The empty circle, for a button that draws its own content (menus). */
export function HeaderCircle(props: { children: ReactNode }) {
  const c = useColors();
  return (
    <View style={[styles.round, { backgroundColor: c.card }]}>
      {props.children}
    </View>
  );
}

export function HeaderButton(props: {
  symbol: SFSymbol;
  label: string;
  color: string;
  onPress: () => void;
  weight?: "regular" | "semibold";
  /** Drawn over the circle (e.g. an unread badge). */
  children?: ReactNode;
}) {
  const c = useColors();
  return (
    <Pressable
      hitSlop={8}
      onPress={() => {
        haptic("tap");
        props.onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      style={({ pressed }) => [
        styles.round,
        { backgroundColor: c.card, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <SymbolView
        name={props.symbol}
        size={HEADER_BUTTON.icon}
        weight={props.weight}
        tintColor={props.color}
      />
      {props.children}
    </Pressable>
  );
}

/**
 * The AI scan button (a photo of a bill → a filled-in entry): the same
 * circle with a slowly turning rainbow rim and a soft breathing glow, so it
 * reads as "the smart one". Tap: scan; long press: pick a photo. Still
 * under reduced motion.
 */
export function AiHeaderButton(props: {
  label: string;
  onPress: () => void;
  onLongPress?: () => void;
  longPressHint?: string;
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const spin = useSharedValue(0);
  const breathe = useSharedValue(1);
  useEffect(() => {
    if (reduce) return;
    spin.value = withRepeat(
      withTiming(360, { duration: 6000, easing: Easing.linear }),
      -1,
    );
    breathe.value = 0.45;
    breathe.value = withRepeat(
      withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
    );
    return () => {
      cancelAnimation(spin);
      cancelAnimation(breathe);
    };
  }, [reduce, spin, breathe]);
  const spinStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spin.value}deg` }],
  }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: breathe.value }));
  return (
    <Pressable
      hitSlop={8}
      onPress={() => {
        haptic("tap");
        props.onPress();
      }}
      onLongPress={
        props.onLongPress
          ? () => {
              haptic("medium");
              props.onLongPress?.();
            }
          : undefined
      }
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      accessibilityHint={props.longPressHint}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.92 : 1 }] })}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.round,
          styles.glow,
          { backgroundColor: c.card },
          glowStyle,
        ]}
      />
      <View style={[styles.round, styles.rim]}>
        <Animated.View style={[styles.spin, spinStyle]}>
          <View
            style={[StyleSheet.absoluteFill, gradient([...GLOW, GLOW[0]])]}
          />
        </Animated.View>
        <View style={[styles.inner, { backgroundColor: c.card }]}>
          <SymbolView
            name="sparkles"
            size={HEADER_BUTTON.icon - 2}
            tintColor={GLOW[1]}
          />
        </View>
      </View>
    </Pressable>
  );
}

const RIM = 2.5;

const styles = StyleSheet.create({
  round: {
    width: HEADER_BUTTON.size,
    height: HEADER_BUTTON.size,
    borderRadius: HEADER_BUTTON.size / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  glow: {
    position: "absolute",
    boxShadow: "0 0 14px 2px rgba(163,92,255,0.7)",
  },
  rim: { overflow: "hidden" },
  spin: { position: "absolute", width: "160%", aspectRatio: 1 },
  inner: {
    width: HEADER_BUTTON.size - RIM * 2,
    height: HEADER_BUTTON.size - RIM * 2,
    borderRadius: (HEADER_BUTTON.size - RIM * 2) / 2,
    alignItems: "center",
    justifyContent: "center",
  },
});
