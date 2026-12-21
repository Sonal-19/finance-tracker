import { onColor, withAlpha } from "$/lib/utils/theme";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { Donut } from "@/components/native/donut";
import { SymbolView, type SymbolViewProps } from "@/components/symbol";
import { formatAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { EASE, easeLayout } from "@/lib/motion";
import { pressedStyle, rippleClip, useRipple } from "@/lib/press";
import { useColors } from "@/lib/theme";

/** A rounded module with a small-caps title, like the Weather app's. */
export function Module(props: {
  title: string;
  icon: SymbolViewProps["name"];
  right?: ReactNode;
  children: ReactNode;
  style?: object;
}) {
  const c = useColors();
  return (
    <Animated.View
      layout={easeLayout}
      style={[styles.module, { backgroundColor: c.card }, props.style]}
    >
      <View style={styles.moduleHead}>
        <SymbolView name={props.icon} size={12} tintColor={c.muted} />
        <Text style={[styles.moduleTitle, { color: c.muted }]}>
          {props.title.toUpperCase()}
        </Text>
        <View style={{ flex: 1 }} />
        {props.right}
      </View>
      {props.children}
    </Animated.View>
  );
}

/** Two-by-two figures: income, net, entries, daily average. */
export function Tiles(props: {
  items: {
    title: string;
    icon: SymbolViewProps["name"];
    value: string;
    color?: string;
    sub?: string;
  }[];
}) {
  const c = useColors();
  return (
    <View style={styles.tiles}>
      {props.items.map((t) => (
        <View key={t.title} style={[styles.tile, { backgroundColor: c.card }]}>
          <View style={styles.moduleHead}>
            <SymbolView name={t.icon} size={12} tintColor={c.muted} />
            <Text style={[styles.moduleTitle, { color: c.muted }]}>
              {t.title.toUpperCase()}
            </Text>
          </View>
          <Text
            style={[styles.tileValue, { color: t.color ?? c.foreground }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {t.value}
          </Text>
          {t.sub ? (
            <Text
              style={[styles.tileSub, { color: c.muted }]}
              numberOfLines={2}
            >
              {t.sub}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

export type CategoryTotal = {
  id: number;
  name: string;
  color: string | null;
  total: number;
  count: number;
};

/** Where the money went: a native donut (Swift Charts) and the top rows.
 * Tapping a row narrows the list to it. */
export function CategoriesModule(props: {
  title: string;
  categories: CategoryTotal[];
  selected: number[];
  onToggle: (id: number) => void;
}) {
  const c = useColors();
  const ripple = useRipple();
  const total = props.categories.reduce((s, x) => s + x.total, 0) || 1;
  const top = props.categories.slice(0, 6);
  const rest = props.categories.slice(6).reduce((s, x) => s + x.total, 0);
  const slices = [
    ...top.map((x) => ({
      x: x.name,
      y: x.total,
      color: x.color ?? c.muted,
    })),
    ...(rest > 0 ? [{ x: "Other", y: rest, color: c.border }] : []),
  ];
  return (
    <Module title={props.title} icon="chart.pie.fill">
      <View style={styles.donutRow}>
        <Donut style={styles.donut} data={slices} />
        <View style={styles.donutText}>
          <Text style={[styles.donutBig, { color: c.foreground }]}>
            {props.categories.length}
          </Text>
          <Text style={[styles.donutSmall, { color: c.muted }]}>
            {props.categories.length === 1 ? "category" : "categories"}
          </Text>
        </View>
      </View>
      {top.map((x) => {
        const on = props.selected.includes(x.id);
        const share = x.total / total;
        const tint = x.color ?? c.primary;
        return (
          <Pressable
            key={x.id}
            onPress={() => {
              haptic("select");
              props.onToggle(x.id);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${x.name}, ${formatAmount(x.total)}`}
            android_ripple={ripple}
            style={({ pressed }) => [
              styles.catRow,
              on && { backgroundColor: withAlpha(tint, 0.14) },
              rippleClip,
              pressedStyle(pressed),
            ]}
          >
            <View style={[styles.catDot, { backgroundColor: tint }]}>
              {on ? (
                <SymbolView
                  name="checkmark"
                  size={10}
                  weight="bold"
                  tintColor={onColor(tint)}
                />
              ) : null}
            </View>
            <View style={styles.catMid}>
              <View style={styles.catLine}>
                <Text
                  style={[styles.catName, { color: c.foreground }]}
                  numberOfLines={1}
                >
                  {x.name}
                </Text>
                <Text style={[styles.catAmount, { color: c.foreground }]}>
                  {formatAmount(x.total)}
                </Text>
              </View>
              <View style={[styles.track, { backgroundColor: c.border }]}>
                <Animated.View
                  entering={FadeIn.duration(EASE.duration)}
                  layout={easeLayout}
                  style={[
                    styles.fill,
                    {
                      width: `${Math.max(2, share * 100)}%`,
                      backgroundColor: tint,
                    },
                  ]}
                />
              </View>
            </View>
            <Text style={[styles.catPct, { color: c.muted }]}>
              {Math.round(share * 100)}%
            </Text>
          </Pressable>
        );
      })}
    </Module>
  );
}

const styles = StyleSheet.create({
  module: {
    marginHorizontal: 16,
    borderRadius: 22,
    padding: 16,
    gap: 10,
    borderCurve: "continuous",
  },
  moduleHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  moduleTitle: { fontSize: 12, fontWeight: "600", letterSpacing: 0.3 },
  tiles: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    paddingHorizontal: 16,
  },
  tile: {
    flexBasis: "47%",
    flexGrow: 1,
    borderRadius: 22,
    padding: 14,
    gap: 6,
    minHeight: 104,
    borderCurve: "continuous",
  },
  tileValue: {
    fontSize: 26,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    marginTop: 2,
  },
  tileSub: { fontSize: 13 },
  donutRow: { alignItems: "center", justifyContent: "center", height: 190 },
  donut: { width: 190, height: 190 },
  donutText: { position: "absolute", alignItems: "center" },
  donutBig: { fontSize: 28, fontWeight: "700" },
  donutSmall: { fontSize: 12 },
  catRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 8,
    marginHorizontal: -8,
    borderRadius: 12,
  },
  catDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  catMid: { flex: 1, gap: 6 },
  catLine: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  catName: { fontSize: 15, fontWeight: "500", flexShrink: 1 },
  catAmount: { fontSize: 15, fontWeight: "600", fontVariant: ["tabular-nums"] },
  track: { height: 5, borderRadius: 3, overflow: "hidden" },
  fill: { height: 5, borderRadius: 3 },
  catPct: {
    width: 38,
    textAlign: "right",
    fontSize: 13,
    fontVariant: ["tabular-nums"],
  },
});
