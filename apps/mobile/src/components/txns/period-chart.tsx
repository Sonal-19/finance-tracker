import { withAlpha } from "$/lib/utils/theme";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { formatAmountShort } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { EASE } from "@/lib/motion";
import { useColors } from "@/lib/theme";

const H = 150;
// Android's Roboto runs wider than SF: give the labels more room.
const AXIS = process.env.EXPO_OS === "android" ? 54 : 44;

/** A round top for the axis: 1, 2, 2.5, 5 × 10ⁿ above `max`. */
function niceMax(max: number) {
  if (max <= 0) return 100;
  const p = 10 ** Math.floor(Math.log10(max));
  for (const k of [1, 2, 2.5, 5, 10]) if (k * p >= max) return k * p;
  return 10 * p;
}

/**
 * One payment far above the rest (rent) would flatten every other bar. When
 * the biggest is over 3× the next, the axis fits the others and the big one
 * is drawn cut, with a gap across it and its value written on top.
 */
function scaleOf(values: number[]) {
  const sorted = [...values].sort((a, b) => b - a);
  const top = sorted[0] ?? 0;
  const next = sorted[1] ?? 0;
  const cut = next > 0 && top > next * 3;
  return { max: niceMax(cut ? next * 1.25 : top), cut };
}

export type Bar = { key: string; value: number; label: string | null };

/**
 * Bars like the Health app's: rounded, the axis on the right, a dashed
 * average. Touch and drag across them to read each one (the headline
 * follows `onScrub`, with a tick per bar); tap one to open it.
 * Bars grow into place when the period changes; one far above the rest is
 * cut (`scaleOf`).
 */
export function PeriodChart(props: {
  bars: Bar[];
  color: string;
  average: number | null;
  /** What it's drawn on: the gap across a cut bar. */
  background: string;
  onScrub: (index: number | null) => void;
  onPick: (key: string) => void;
}) {
  const c = useColors();
  const { bars, color } = props;
  const [width, setWidth] = useState(0);
  const { max, cut } = scaleOf(bars.map((b) => b.value));
  const cutAt = cut ? bars.findIndex((b) => b.value > max) : -1;
  const plot = Math.max(1, width - AXIS);
  const n = Math.max(1, bars.length);
  const slot = plot / n;
  const barW = Math.max(3, Math.min(28, slot * (n > 20 ? 0.62 : 0.56)));

  const selected = useSharedValue(-1);
  const down = useSharedValue([0, 0, 0]);
  const tick = () => haptic("select");
  const scrub = (i: number | null) => props.onScrub(i);
  const pick = (i: number) => {
    const b = bars[i];
    if (!b) return;
    haptic("tap");
    props.onPick(b.key);
  };
  const indexAt = (x: number) => {
    "worklet";
    return Math.max(0, Math.min(n - 1, Math.floor(x / slot)));
  };
  const pan = usePanGesture({
    activeOffsetX: [-6, 6],
    failOffsetY: [-12, 12],
    onBegin: (e) => {
      "worklet";
      down.value = [e.x, e.y, Date.now()];
    },
    onActivate: (e) => {
      "worklet";
      const i = indexAt(e.x);
      selected.value = i;
      scheduleOnRN(tick);
      scheduleOnRN(scrub, i);
    },
    onUpdate: (e) => {
      "worklet";
      if (selected.value < 0) return;
      const i = indexAt(e.x);
      if (i !== selected.value) {
        selected.value = i;
        scheduleOnRN(tick);
        scheduleOnRN(scrub, i);
      }
    },
    onFinalize: (e) => {
      "worklet";
      if (selected.value >= 0) {
        selected.value = -1;
        scheduleOnRN(scrub, null);
      } else if (
        Math.abs(e.x - down.value[0]!) < 8 &&
        Math.abs(e.y - down.value[1]!) < 8 &&
        Date.now() - down.value[2]! < 350 &&
        e.x < n * slot
      ) {
        scheduleOnRN(pick, indexAt(e.x));
      }
    },
  });

  const ruleStyle = useAnimatedStyle(() => ({
    opacity: withTiming(selected.value >= 0 ? 1 : 0, { duration: 120 }),
    transform: [
      { translateX: (Math.max(0, selected.value) + 0.5) * slot - 0.5 },
    ],
  }));

  const grid = [max, max / 2, 0];
  const avgY =
    props.average && props.average <= max
      ? H - (props.average / max) * H
      : null;

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <GestureDetector gesture={pan}>
        <View style={{ height: H + 22 }}>
          {grid.map((v) => (
            <View
              key={v}
              style={[styles.gridRow, { top: H - (v / max) * H }]}
              pointerEvents="none"
            >
              <View
                style={[
                  styles.gridLine,
                  { width: plot, backgroundColor: c.border },
                ]}
              />
              <Text
                style={[styles.axis, { color: c.muted }]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {v ? formatAmountShort(v) : "0"}
              </Text>
            </View>
          ))}
          {width
            ? bars.map((b, i) => (
                <BarView
                  key={`${b.key}`}
                  i={i}
                  n={n}
                  x={i * slot + (slot - barW) / 2}
                  w={barW}
                  h={(Math.min(b.value, max) / max) * H}
                  color={color}
                  dimColor={withAlpha(color, 0.35)}
                  selected={selected}
                />
              ))
            : null}
          {cutAt >= 0 && width ? (
            <>
              <View
                pointerEvents="none"
                style={[
                  styles.cut,
                  {
                    left: cutAt * slot + (slot - barW) / 2 - 3,
                    width: barW + 6,
                    backgroundColor: props.background,
                  },
                ]}
              />
              <Text
                numberOfLines={1}
                allowFontScaling={false}
                style={[
                  styles.cutLabel,
                  { color },
                  // Beside the bar, on the side with room for it.
                  cutAt < n / 2
                    ? { left: (cutAt + 0.5) * slot + barW / 2 + 5 }
                    : {
                        right: width - ((cutAt + 0.5) * slot - barW / 2) + 5,
                      },
                ]}
              >
                {formatAmountShort(bars[cutAt]!.value)}
              </Text>
            </>
          ) : null}
          {avgY !== null && width ? (
            <View
              pointerEvents="none"
              style={[styles.avg, { top: avgY, width: plot }]}
            >
              <View style={[styles.avgLine, { borderColor: c.foreground }]} />
            </View>
          ) : null}
          <Animated.View
            pointerEvents="none"
            style={[styles.rule, { backgroundColor: c.muted }, ruleStyle]}
          />
          {bars.map((b, i) =>
            b.label ? (
              <Text
                key={`l${b.key}`}
                numberOfLines={1}
                allowFontScaling={false}
                style={[
                  styles.xLabel,
                  {
                    color: c.muted,
                    left: i * slot + slot / 2 - 20,
                  },
                ]}
              >
                {b.label}
              </Text>
            ) : null,
          )}
        </View>
      </GestureDetector>
    </View>
  );
}

function BarView(props: {
  i: number;
  n: number;
  x: number;
  w: number;
  h: number;
  color: string;
  dimColor: string;
  selected: SharedValue<number>;
}) {
  const { i, n, selected } = props;
  const height = useSharedValue(0);
  const grown = useRef(false);
  useEffect(() => {
    const to = Math.max(props.h, props.h > 0 ? 3 : 0);
    // Ease in place, no spring: the first time the bars rise left to
    // right in one short sweep; after that (another period, new data)
    // they all glide to their new heights together.
    const ease = withTiming(to, EASE);
    height.value = grown.current
      ? ease
      : withDelay(Math.min(i, 40) * Math.min(6, 160 / n), ease);
    grown.current = true;
  }, [props.h, height, i, n]);
  const style = useAnimatedStyle(() => ({
    height: height.value,
    backgroundColor:
      selected.value < 0 || selected.value === i ? props.color : props.dimColor,
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.bar,
        {
          left: props.x,
          width: props.w,
          borderTopLeftRadius: Math.min(5, props.w / 2),
          borderTopRightRadius: Math.min(5, props.w / 2),
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  gridRow: {
    position: "absolute",
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    height: 1,
  },
  gridLine: { height: StyleSheet.hairlineWidth },
  axis: {
    position: "absolute",
    right: 0,
    width: AXIS - 6,
    fontSize: 11,
    fontVariant: ["tabular-nums"],
    top: -7,
  },
  bar: { position: "absolute", bottom: 22 },
  cut: {
    position: "absolute",
    top: 16,
    height: 4,
    transform: [{ rotate: "-14deg" }],
  },
  cutLabel: {
    position: "absolute",
    top: 1,
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  avg: { position: "absolute", left: 0, height: 1 },
  avgLine: {
    borderTopWidth: 1.5,
    borderStyle: "dashed",
    opacity: 0.55,
  },
  rule: {
    position: "absolute",
    top: -6,
    left: 0,
    width: 1,
    height: H + 6,
  },
  xLabel: {
    position: "absolute",
    top: H + 5,
    width: 40,
    textAlign: "center",
    fontSize: 11,
    fontWeight: "500",
  },
});
