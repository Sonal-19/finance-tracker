import { useState } from "react";
import { type LayoutChangeEvent, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import type { DonutProps } from "./donut";

/** Same look as the iOS chart: a ring (62% inner radius) with small gaps. */
const INNER = 0.62;
const GAP_DEG = 1.5;

export function Donut({ data, style }: DonutProps) {
  const [size, setSize] = useState(0);
  const onLayout = (e: LayoutChangeEvent) =>
    setSize(Math.min(e.nativeEvent.layout.width, e.nativeEvent.layout.height));

  const total = data.reduce((s, d) => s + Math.max(0, d.y), 0);
  const outer = size / 2;
  const stroke = outer * (1 - INNER);
  const r = outer - stroke / 2;
  const circ = 2 * Math.PI * r;
  const gap = data.length > 1 ? (GAP_DEG / 360) * circ : 0;

  // Where each slice starts along the ring.
  const lens = data.map((d) => (Math.max(0, d.y) / total) * circ);
  const starts = lens.map((_, i) =>
    lens.slice(0, i).reduce((a, b) => a + b, 0),
  );
  return (
    <View style={style} onLayout={onLayout}>
      {size > 0 && total > 0 ? (
        <Svg width={size} height={size} style={{ alignSelf: "center" }}>
          {data.map((d, i) => {
            const len = lens[i]!;
            const offset = starts[i]!;
            const dash = Math.max(0, len - gap);
            const el = (
              <Circle
                key={d.x}
                cx={outer}
                cy={outer}
                r={r}
                fill="none"
                stroke={d.color}
                strokeWidth={stroke}
                strokeDasharray={`${dash} ${circ - dash}`}
                strokeDashoffset={-offset}
                // Start at 12 o'clock and go clockwise, like Swift Charts.
                transform={`rotate(-90 ${outer} ${outer})`}
              />
            );
            return el;
          })}
        </Svg>
      ) : null}
    </View>
  );
}
