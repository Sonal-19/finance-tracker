import { Chart, Host } from "@expo/ui/swift-ui";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";
import { formatAmount, formatAmountShort } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import {
  addDays,
  dayOfMonth,
  monthLong,
  type Range,
  weekday,
} from "@/lib/periods";
import { useColors } from "@/lib/theme";
import { mix, onColor, withAlpha } from "$/lib/utils/theme";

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
      layout={LinearTransition.springify().damping(20)}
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
        <Host style={styles.donut}>
          <Chart
            type="pie"
            data={slices}
            animate
            pieStyle={{
              innerRadius: 0.62,
              angularInset: 1.5,
              cornerRadius: 4,
              opacity: 1,
            }}
          />
        </Host>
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
            style={({ pressed }) => [
              styles.catRow,
              on && { backgroundColor: withAlpha(tint, 0.14) },
              { opacity: pressed ? 0.6 : 1 },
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
                  entering={FadeIn}
                  layout={LinearTransition.springify().damping(18)}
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

const WEEK = ["M", "T", "W", "T", "F", "S", "S"];

/**
 * A month of days, each tinted by what was spent that day (deeper = more),
 * a dot under days with income, today ringed, the period on show filled.
 * Tap a day to open it; the chevrons move a month.
 */
export function CalendarModule(props: {
  month: Range;
  today: string;
  spend: Map<string, { income: number; expense: number }>;
  active: Range | null;
  onPickDay: (date: string) => void;
  onMonth: (n: number) => void;
  canNext: boolean;
}) {
  const c = useColors();
  const { month, today, spend, active } = props;
  const max = Math.max(1, ...[...spend.values()].map((d) => d.expense));
  const cells: (string | null)[] = [
    ...Array.from({ length: weekday(month.from) }, () => null),
  ];
  for (let d = month.from; d <= month.to; d = addDays(d, 1)) cells.push(d);
  while (cells.length % 7) cells.push(null);

  return (
    <Module
      title="Calendar"
      icon="calendar"
      right={
        <View style={styles.calNav}>
          <NavButton
            icon="chevron.left"
            label="Previous month"
            onPress={() => props.onMonth(-1)}
          />
          <NavButton
            icon="chevron.right"
            label="Next month"
            disabled={!props.canNext}
            onPress={() => props.onMonth(1)}
          />
        </View>
      }
    >
      <Text style={[styles.calTitle, { color: c.foreground }]}>
        {monthLong(month.from)} {month.from.slice(0, 4)}
      </Text>
      <View style={styles.calRow}>
        {WEEK.map((w, i) => (
          <Text key={`${w}${i}`} style={[styles.calWeek, { color: c.muted }]}>
            {w}
          </Text>
        ))}
      </View>
      {Array.from({ length: cells.length / 7 }, (_, r) => (
        <View key={r} style={styles.calRow}>
          {cells.slice(r * 7, r * 7 + 7).map((d, i) => {
            if (!d) return <View key={`x${i}`} style={styles.calCell} />;
            const day = spend.get(d);
            const heat = day?.expense ? 0.18 + 0.72 * (day.expense / max) : 0;
            const inActive = !!active && d >= active.from && d <= active.to;
            // A picked day is filled; a picked week is ringed.
            const picked = inActive && active?.from === active?.to;
            const ringed = inActive && !picked;
            const future = d > today;
            const fill = picked
              ? c.primary
              : heat
                ? mix(c.card, c.expense, heat)
                : "transparent";
            const fg = picked
              ? onColor(c.primary)
              : heat > 0.55
                ? onColor(fill)
                : future
                  ? c.muted
                  : c.foreground;
            return (
              <Pressable
                key={d}
                disabled={future}
                onPress={() => {
                  haptic("select");
                  props.onPickDay(d);
                }}
                accessibilityRole="button"
                accessibilityLabel={`${dayOfMonth(d)} ${monthLong(d)}${
                  day?.expense ? `, spent ${formatAmount(day.expense)}` : ""
                }`}
                style={styles.calCell}
              >
                <View
                  style={[
                    styles.calDay,
                    { backgroundColor: fill },
                    d === today &&
                      !inActive && {
                        borderWidth: 1.5,
                        borderColor: c.primary,
                      },
                  ]}
                >
                  <Text style={[styles.calNum, { color: fg }]}>
                    {dayOfMonth(d)}
                  </Text>
                </View>
                <View
                  style={[
                    styles.calDot,
                    { backgroundColor: day?.income ? c.income : "transparent" },
                  ]}
                />
              </Pressable>
            );
          })}
        </View>
      ))}
      <View style={styles.legend}>
        <Text style={[styles.legendText, { color: c.muted }]}>Less</Text>
        {[0.18, 0.42, 0.66, 0.9].map((k) => (
          <View
            key={k}
            style={[
              styles.legendSwatch,
              { backgroundColor: mix(c.card, c.expense, k) },
            ]}
          />
        ))}
        <Text style={[styles.legendText, { color: c.muted }]}>More spent</Text>
        <View style={{ flex: 1 }} />
        <View
          style={[styles.calDot, { backgroundColor: c.income, marginTop: 0 }]}
        />
        <Text style={[styles.legendText, { color: c.muted }]}>Income</Text>
      </View>
      <Text style={[styles.calFoot, { color: c.muted }]}>
        Biggest day {(() => {
          let best: [string, number] | null = null;
          for (const [d, v] of spend)
            if (
              d >= month.from &&
              d <= month.to &&
              (!best || v.expense > best[1])
            )
              best = [d, v.expense];
          return best && best[1] > 0
            ? `${dayOfMonth(best[0])} ${monthLong(best[0]).slice(0, 3)} · ${formatAmountShort(best[1])}`
            : "—";
        })()}
      </Text>
    </Module>
  );
}

function NavButton(props: {
  icon: SymbolViewProps["name"];
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      hitSlop={8}
      disabled={props.disabled}
      onPress={() => {
        haptic("select");
        props.onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      style={({ pressed }) => [
        styles.navBtn,
        {
          backgroundColor: c.background,
          opacity: props.disabled ? 0.3 : pressed ? 0.6 : 1,
        },
      ]}
    >
      <SymbolView
        name={props.icon}
        size={12}
        weight="semibold"
        tintColor={c.foreground}
      />
    </Pressable>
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
  calNav: { flexDirection: "row", gap: 8 },
  navBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  calTitle: {
    fontSize: 20,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 2,
  },
  calRow: { flexDirection: "row" },
  calWeek: { flex: 1, textAlign: "center", fontSize: 12, fontWeight: "600" },
  calCell: { flex: 1, alignItems: "center", paddingVertical: 3 },
  calDay: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  calNum: { fontSize: 15, fontWeight: "500", fontVariant: ["tabular-nums"] },
  calDot: { width: 4, height: 4, borderRadius: 2, marginTop: 2 },
  legend: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 },
  legendText: { fontSize: 11, marginHorizontal: 2 },
  legendSwatch: { width: 12, height: 12, borderRadius: 3 },
  calFoot: { fontSize: 13 },
});
