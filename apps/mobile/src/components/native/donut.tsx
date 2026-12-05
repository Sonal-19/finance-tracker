import { Chart, Host } from "@expo/ui/swift-ui";
import type { StyleProp, ViewStyle } from "react-native";

/**
 * A donut of shares: Swift Charts on iOS, SVG arcs on Android
 * (`donut.android.tsx`). `y` is any non-negative number (paise here).
 */
export type DonutSlice = { x: string; y: number; color: string };
export type DonutProps = {
  data: readonly DonutSlice[];
  style: StyleProp<ViewStyle>;
};

export function Donut({ data, style }: DonutProps) {
  return (
    <Host style={style}>
      <Chart
        type="pie"
        data={[...data]}
        animate
        pieStyle={{
          innerRadius: 0.62,
          angularInset: 1.5,
          cornerRadius: 4,
          opacity: 1,
        }}
      />
    </Host>
  );
}
