import { withAlpha } from "$/lib/utils/color-math";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import { useSharedValue } from "react-native-reanimated";
import Svg, { Circle, Line, Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { formatAmountShort } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

const H = 170;
const PAD = 8;
const TICKS = [1, 8, 15, 22, 29];

export function SpendChart(props: {
  line: number[];
  lastLine: number[];
  days: number;
  forecast: number | null;
  scrub: number | null;
  onScrub: (day: number | null) => void;
}) {
  const c = useColors();
  const { line, lastLine, days, forecast, scrub, onScrub } = props;
  const [width, setWidth] = useState(0);
  const at = useSharedValue(-1);
  const span = Math.max(days, lastLine.length, 2) - 1;
  const max = Math.max(1, ...line, ...lastLine, forecast ?? 0);
  const x = (day: number) => PAD + (day / span) * Math.max(1, width - PAD * 2);
  const y = (v: number) => H - PAD - (v / max) * (H - PAD * 2);
  const path = (values: number[]) =>
    values.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join("");

  const pick = (day: number | null) => {
    if (day !== null) haptic("select");
    onScrub(day);
  };
  const dayAt = (px: number) => {
    "worklet";
    const day = Math.round(((px - PAD) / Math.max(1, width - PAD * 2)) * span);
    return Math.max(0, Math.min(span, day));
  };
  const move = (px: number) => {
    "worklet";
    const day = dayAt(px);
    if (day === at.value) return;
    at.value = day;
    scheduleOnRN(pick, day);
  };
  const pan = usePanGesture({
    activeOffsetX: [-6, 6],
    failOffsetY: [-12, 12],
    onActivate: (e) => {
      "worklet";
      move(e.x);
    },
    onUpdate: (e) => {
      "worklet";
      move(e.x);
    },
    onFinalize: () => {
      "worklet";
      if (at.value < 0) return;
      at.value = -1;
      scheduleOnRN(pick, null);
    },
  });

  const end = line.length - 1;
  const dot = scrub === null ? end : Math.min(scrub, end);
  return (
    <GestureDetector gesture={pan}>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Spending through the month. Now ${formatAmountShort(line[end])}`}
      >
        <Svg width="100%" height={H}>
          {width ? (
            <>
              <Line
                x1={0}
                x2={width}
                y1={H - PAD}
                y2={H - PAD}
                stroke={c.border}
                strokeWidth={StyleSheet.hairlineWidth}
              />
              <Path
                d={path(lastLine)}
                stroke={c.muted}
                strokeOpacity={0.6}
                strokeWidth={2}
                strokeLinejoin="round"
                fill="none"
              />
              {line.length > 1 ? (
                <Path
                  d={`${path(line)}L${x(end)},${H - PAD}L${x(0)},${H - PAD}Z`}
                  fill={withAlpha(c.primary, 0.14)}
                />
              ) : null}
              {forecast !== null && end >= 0 ? (
                <Path
                  d={`M${x(end)},${y(line[end]!)}L${x(days - 1)},${y(forecast)}`}
                  stroke={c.primary}
                  strokeWidth={2}
                  strokeDasharray="2 6"
                  strokeLinecap="round"
                />
              ) : null}
              <Path
                d={path(line)}
                stroke={c.primary}
                strokeWidth={3}
                strokeLinejoin="round"
                strokeLinecap="round"
                fill="none"
              />
              {scrub !== null ? (
                <Line
                  x1={x(scrub)}
                  x2={x(scrub)}
                  y1={0}
                  y2={H - PAD}
                  stroke={c.muted}
                  strokeWidth={1}
                />
              ) : null}
              {scrub !== null && lastLine[scrub] !== undefined ? (
                <Circle
                  cx={x(scrub)}
                  cy={y(lastLine[scrub])}
                  r={4}
                  fill={c.muted}
                />
              ) : null}
              {dot >= 0 ? (
                <Circle
                  cx={x(dot)}
                  cy={y(line[dot]!)}
                  r={5}
                  fill={c.primary}
                  stroke={c.card}
                  strokeWidth={2}
                />
              ) : null}
            </>
          ) : null}
        </Svg>
        <View style={styles.axis}>
          {width
            ? TICKS.map((d) => (
                <Text
                  key={d}
                  allowFontScaling={false}
                  style={[styles.tick, { color: c.muted, left: x(d - 1) - 15 }]}
                >
                  {d}
                </Text>
              ))
            : null}
        </View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  axis: { height: 16 },
  tick: {
    position: "absolute",
    width: 30,
    textAlign: "center",
    fontSize: 11,
    fontWeight: "500",
  },
});
