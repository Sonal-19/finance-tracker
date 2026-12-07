import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useCallback, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  interpolateColor,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useLatest } from "@/lib/use-latest";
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

/**
 * One word on the photo. It has no timer of its own: the photo's shared
 * clocks drive every word (cheap for a long bill). Words light up in
 * reading order as the line passes, the ones that aren't a field fade back
 * after, and a field's words hop off the paper just before they fly.
 */
export function WordGlow(props: {
  box: readonly number[];
  /** its glow colour */
  hue: string;
  /** the field's colour, for a field's words */
  color?: string;
  /** which field (flight order), -1 for any other word */
  group: number;
  /** ms into `clock` when it lights */
  delay: number;
  /** stays lit when the rest fade back (item lines) */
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
    // A flash as the reading line passes, settling to a steady glow.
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

/** A field's words hop off the photo one field after another, this far
 * apart (same stagger as the flights that follow), each hop this long. */
export const HOP_STAGGER = 140;
export const HOP_MS = 420;

const FLIGHT_MS = 1100;
/** When the value counts as landed (the field pops in under it). */
const LAND_AT = 0.86;
const clamp01 = (v: number) => {
  "worklet";
  return Math.min(1, Math.max(0, v));
};
const easeInOut = (v: number) => {
  "worklet";
  return v < 0.5 ? 4 * v * v * v : 1 - (-2 * v + 2) ** 3 / 2;
};
const easeOutBack = (v: number) => {
  "worklet";
  const c = 1.70158;
  return 1 + (c + 1) * (v - 1) ** 3 + c * (v - 1) ** 2;
};

/**
 * A value leaving the photo for its field, like the web's: the words' own
 * pixels lift off the paper on a glowing plate, arc over to the field while
 * turning into the value's text, and land in a few sparks. Everything runs
 * on one shared value; the "pixels" are the same photo, clipped.
 */
export function Flight(props: {
  text: string;
  uri: string;
  /** where the photo is drawn, and the words' box on it (fractions) */
  photo: Rect;
  box: readonly number[];
  to: Rect;
  align: "center" | "left";
  delay: number;
  onLand: () => void;
}) {
  const p = useSharedValue(0);
  const { photo, box, to } = props;
  const from = {
    x: photo.x + box[0]! * photo.w,
    y: photo.y + box[1]! * photo.h,
    w: Math.max(4, (box[2]! - box[0]!) * photo.w),
    h: Math.max(8, (box[3]! - box[1]!) * photo.h),
  };
  const size = Math.min(40, Math.max(16, to.h * 0.5));
  // The text's width, measured once laid out (for a left-aligned landing).
  const textW = useSharedValue(0);
  // Started once; a re-render mustn't restart (and so cancel) the flight.
  const land = useLatest(props.onLand);
  const onLand = useCallback(() => land.current(), [land]);
  const landed = useSharedValue(0);
  useAnimatedReaction(
    () => p.value >= LAND_AT,
    (now) => {
      if (now && !landed.value) {
        landed.value = 1;
        scheduleOnRN(onLand);
      }
    },
  );
  useEffect(() => {
    p.value = withDelay(
      props.delay,
      withTiming(1, { duration: FLIGHT_MS, easing: Easing.linear }),
    );
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const end = useDerivedValue(() => ({
    x:
      props.align === "center"
        ? to.x + to.w / 2
        : to.x + 14 + (textW.value || to.w * 0.5) / 2,
    y: to.y + to.h / 2,
  }));
  /** Where the middle of the flying value is now. */
  const at = useDerivedValue(() => {
    const v = p.value;
    const lift = easeOutBack(clamp01(v / 0.2));
    const q = easeInOut(clamp01((v - 0.16) / 0.7));
    const x0 = from.x + from.w / 2;
    const y0 = from.y + from.h / 2 - 14 * lift;
    const { x: x1, y: y1 } = end.value;
    // A gentle arc up and over.
    const mx = (x0 + x1) / 2;
    const my = Math.min(y0, y1) - 80;
    const u = 1 - q;
    return {
      x: u * u * x0 + 2 * u * q * mx + q * q * x1,
      y: u * u * y0 + 2 * u * q * my + q * q * y1,
      lift,
      morph: clamp01((v - 0.28) / 0.25),
      fade: clamp01((v - LAND_AT - 0.02) / 0.12),
      q,
    };
  });

  const pixels = useAnimatedStyle(() => {
    const a = at.value;
    return {
      opacity: (1 - a.morph) * (p.value > 0 ? 1 : 0),
      transform: [
        { translateX: a.x - from.w / 2 },
        { translateY: a.y - from.h / 2 },
        { scale: 1 + 0.35 * a.lift },
      ],
    };
  });
  const text = useAnimatedStyle(() => {
    const a = at.value;
    // As tall as the words at first, the field's size on landing.
    const s0 = (from.h * 1.15) / size;
    return {
      opacity: a.morph * (1 - a.fade),
      color: interpolateColor(a.q, [0, 0.5, 1], [GLOW[0], GLOW[1], GLOW[2]]),
      transform: [
        { translateX: a.x - TEXT_BOX / 2 },
        { translateY: a.y - size * 0.7 },
        { scale: (s0 + (1 - s0) * a.q) * (1 + 0.2 * a.lift * (1 - a.q)) },
      ],
    };
  });

  return (
    <>
      <Animated.View pointerEvents="none" style={[styles.flight, pixels]}>
        <View
          style={[
            styles.plate,
            {
              width: from.w + 6,
              height: from.h + 4,
              boxShadow: `0 0 18px ${GLOW[1]}`,
            },
          ]}
        >
          <View style={{ width: from.w, height: from.h, overflow: "hidden" }}>
            <Image
              source={{ uri: props.uri }}
              style={{
                position: "absolute",
                width: photo.w,
                height: photo.h,
                left: -box[0]! * photo.w,
                top: -box[1]! * photo.h,
              }}
              contentFit="fill"
            />
          </View>
        </View>
      </Animated.View>
      <Animated.Text
        pointerEvents="none"
        numberOfLines={1}
        style={[
          styles.flightText,
          { fontSize: size, lineHeight: size * 1.4 },
          text,
        ]}
        onTextLayout={(e) => {
          textW.value = e.nativeEvent.lines[0]?.width ?? 0;
        }}
      >
        {props.text}
      </Animated.Text>
      {SPARKS.map((k) => (
        <Spark key={k} k={k} p={p} at={end} />
      ))}
    </>
  );
}

const TEXT_BOX = 360;
const SPARKS = [0, 1, 2, 3, 4, 5, 6, 7];

/** One spark of the landing burst. */
function Spark(props: {
  k: number;
  p: SharedValue<number>;
  at: SharedValue<{ x: number; y: number }>;
}) {
  const { k, p, at } = props;
  const angle = (k / SPARKS.length) * Math.PI * 2 + 0.3;
  const style = useAnimatedStyle(() => {
    const b = clamp01((p.value - LAND_AT) / (1 - LAND_AT));
    const d = 6 + 30 * Math.sqrt(b);
    return {
      opacity: b > 0 ? 1 - b : 0,
      transform: [
        { translateX: at.value.x + Math.cos(angle) * d - 3 },
        { translateY: at.value.y + Math.sin(angle) * d - 3 - 10 * b },
        { scale: 1.2 - 0.7 * b },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.spark, { backgroundColor: GLOW[k % GLOW.length] }, style]}
    />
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
  flight: { position: "absolute", left: 0, top: 0 },
  plate: {
    marginLeft: -3,
    marginTop: -2,
    padding: 2,
    paddingHorizontal: 3,
    borderRadius: 5,
    backgroundColor: "rgba(255,255,255,0.92)",
  },
  flightText: {
    position: "absolute",
    left: 0,
    top: 0,
    width: TEXT_BOX,
    textAlign: "center",
    fontWeight: "800",
    textShadowColor: GLOW[1],
    textShadowRadius: 12,
  },
  spark: {
    position: "absolute",
    left: 0,
    top: 0,
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
