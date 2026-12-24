import { Image } from "expo-image";
import { useCallback, useEffect } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  interpolateColor,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { useLatest } from "@/lib/use-latest";

import { styles, TEXT_BOX } from "./flight.styles";
import { GLOW, type Rect } from "./geometry";

export const HOP_STAGGER = 140;

export const HOP_MS = 420;

const FLIGHT_MS = 1100;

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

export function Flight(props: {
  text: string;
  uri: string;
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
  const textW = useSharedValue(0);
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
  const at = useDerivedValue(() => {
    const v = p.value;
    const lift = easeOutBack(clamp01(v / 0.2));
    const q = easeInOut(clamp01((v - 0.16) / 0.7));
    const x0 = from.x + from.w / 2;
    const y0 = from.y + from.h / 2 - 14 * lift;
    const { x: x1, y: y1 } = end.value;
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

const SPARKS = [0, 1, 2, 3, 4, 5, 6, 7];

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
