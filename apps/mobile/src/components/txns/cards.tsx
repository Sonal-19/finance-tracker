import { withAlpha } from "$/lib/utils/theme";
import { type ReactNode, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { EntityIcon } from "@/components/entity-icon";
import { NativeButton } from "@/components/native/button";
import { SymbolView, type SymbolViewProps } from "@/components/symbol";
import { formatAmount, formatAmountShort } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { easeLayout } from "@/lib/motion";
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

/** Money in against money out: one bar in two colours, and what's left.
 * Both must be more than nothing. */
export function FlowCard(props: { income: number; expense: number }) {
  const c = useColors();
  const { income, expense } = props;
  const net = income - expense;
  const side = (label: string, value: number, color: string, end = false) => (
    <View style={[styles.flowSide, end && styles.flowEnd]}>
      <View style={styles.flowLabel}>
        <View style={[styles.flowDot, { backgroundColor: color }]} />
        <Text style={[styles.small, { color: c.muted }]}>{label}</Text>
      </View>
      <Text
        style={[styles.flowValue, { color: c.foreground }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {formatAmountShort(value)}
      </Text>
    </View>
  );
  return (
    <Module title="Money in and out" icon="arrow.left.arrow.right">
      <View style={styles.flowRow}>
        {side("In", income, c.income)}
        {side("Out", expense, c.expense, true)}
      </View>
      <View style={styles.flowBar}>
        <Animated.View
          layout={easeLayout}
          style={[styles.flowPart, { flex: income, backgroundColor: c.income }]}
        />
        <Animated.View
          layout={easeLayout}
          style={[
            styles.flowPart,
            { flex: expense, backgroundColor: c.expense },
          ]}
        />
      </View>
      <Text style={[styles.flowNote, { color: c.muted }]}>
        {net >= 0 ? (
          <>
            You kept{" "}
            <Text style={[styles.strong, { color: c.income }]}>
              {formatAmountShort(net)}
            </Text>
            , {Math.round((net / income) * 100)}% of what came in
          </>
        ) : (
          <>
            <Text style={[styles.strong, { color: c.expense }]}>
              {formatAmountShort(-net)}
            </Text>{" "}
            more went out than came in
          </>
        )}
      </Text>
    </Module>
  );
}

export type Highlight = {
  title: string;
  icon: SymbolViewProps["name"];
  value: string;
  sub?: string;
  onPress?: () => void;
};

/** What stands out in the period, as small tiles two to a row; one that
 * leads somewhere (the biggest day) opens it. */
export function Highlights({ items }: { items: Highlight[] }) {
  const c = useColors();
  const ripple = useRipple();
  return (
    <View style={styles.tiles}>
      {items.map((t) => (
        <Pressable
          key={t.title}
          disabled={!t.onPress}
          android_ripple={ripple}
          onPress={() => {
            haptic("tap");
            t.onPress?.();
          }}
          accessible
          accessibilityRole={t.onPress ? "button" : undefined}
          style={({ pressed }) => [
            styles.tile,
            { backgroundColor: c.card },
            rippleClip,
            pressedStyle(pressed),
          ]}
        >
          <View style={styles.moduleHead}>
            <SymbolView name={t.icon} size={12} tintColor={c.muted} />
            <Text
              style={[styles.moduleTitle, styles.flex, { color: c.muted }]}
              numberOfLines={1}
            >
              {t.title.toUpperCase()}
            </Text>
            {t.onPress ? (
              <SymbolView name="chevron.right" size={11} tintColor={c.muted} />
            ) : null}
          </View>
          <Text
            style={[styles.tileValue, { color: c.foreground }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {t.value}
          </Text>
          {t.sub ? (
            <Text style={[styles.small, { color: c.muted }]} numberOfLines={1}>
              {t.sub}
            </Text>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}

export type CategoryTotal = {
  id: number;
  name: string;
  icon?: string | null;
  color: string | null;
  total: number;
  count: number;
};

/** Rows shown before "Show all". */
const TOP = 5;

/** Where the money went: one bar split by category, then a row for each.
 * Tapping a row narrows the list to it. */
export function CategoriesModule(props: {
  title: string;
  categories: CategoryTotal[];
  selected: number[];
  onToggle: (id: number) => void;
}) {
  const c = useColors();
  const ripple = useRipple();
  const [all, setAll] = useState(false);
  const { categories, selected } = props;
  const total = categories.reduce((s, x) => s + x.total, 0) || 1;
  // A picked category stays in sight, also when it isn't a top one.
  const rows = categories.filter(
    (x, i) => all || i < TOP || selected.includes(x.id),
  );
  return (
    <Module title={props.title} icon="chart.pie.fill">
      <View style={styles.share} accessible={false}>
        {categories.map((x) => (
          <View
            key={x.id}
            style={{
              flex: x.total,
              minWidth: 2,
              backgroundColor: x.color ?? c.muted,
              opacity: selected.length && !selected.includes(x.id) ? 0.3 : 1,
            }}
          />
        ))}
      </View>
      <View>
        {rows.map((x) => {
          const on = selected.includes(x.id);
          const share = Math.round((x.total / total) * 100);
          return (
            <Pressable
              key={x.id}
              onPress={() => {
                haptic("select");
                props.onToggle(x.id);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${x.name}, ${formatAmount(x.total)}, ${share}%`}
              accessibilityHint="Shows only its entries"
              android_ripple={ripple}
              style={({ pressed }) => [
                styles.catRow,
                on && {
                  backgroundColor: withAlpha(x.color ?? c.primary, 0.14),
                },
                rippleClip,
                pressedStyle(pressed),
              ]}
            >
              <EntityIcon
                icon={x.icon}
                name={x.name}
                color={x.color}
                size={34}
              />
              <View style={styles.flex}>
                <Text
                  style={[styles.catName, { color: c.foreground }]}
                  numberOfLines={1}
                >
                  {x.name}
                </Text>
                <Text style={[styles.small, { color: c.muted }]}>
                  {x.count} {x.count === 1 ? "entry" : "entries"}
                </Text>
              </View>
              <View style={styles.catEnd}>
                <Text style={[styles.catAmount, { color: c.foreground }]}>
                  {formatAmount(x.total)}
                </Text>
                <Text style={[styles.small, { color: c.muted }]}>
                  {share || "<1"}%
                </Text>
              </View>
              {on ? (
                <SymbolView
                  name="checkmark.circle.fill"
                  size={18}
                  tintColor={c.primary}
                />
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {categories.length > TOP ? (
        <NativeButton
          variant="plain"
          size="small"
          label={all ? "Show fewer" : `Show all ${categories.length}`}
          onPress={() => setAll((v) => !v)}
          style={styles.more}
        />
      ) : null}
    </Module>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  module: {
    marginHorizontal: 16,
    borderRadius: 22,
    padding: 16,
    gap: 12,
    borderCurve: "continuous",
  },
  moduleHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  moduleTitle: { fontSize: 12, fontWeight: "600", letterSpacing: 0.3 },
  small: { fontSize: 13, fontVariant: ["tabular-nums"] },
  strong: { fontWeight: "600" },
  flowRow: { flexDirection: "row", gap: 12 },
  flowSide: { flex: 1, gap: 2 },
  flowEnd: { alignItems: "flex-end" },
  flowLabel: { flexDirection: "row", alignItems: "center", gap: 6 },
  flowDot: { width: 8, height: 8, borderRadius: 4 },
  flowValue: {
    fontSize: 22,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  flowBar: { flexDirection: "row", gap: 3, height: 10 },
  flowPart: { minWidth: 6, borderRadius: 5 },
  flowNote: { fontSize: 14 },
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
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 3,
    borderCurve: "continuous",
  },
  tileValue: {
    fontSize: 22,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  share: {
    flexDirection: "row",
    gap: 2,
    height: 14,
    borderRadius: 7,
    overflow: "hidden",
  },
  catRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 8,
    marginHorizontal: -8,
    borderRadius: 14,
  },
  catName: { fontSize: 16, fontWeight: "500" },
  catAmount: { fontSize: 16, fontWeight: "600", fontVariant: ["tabular-nums"] },
  catEnd: { alignItems: "flex-end" },
  more: { alignSelf: "center" },
});
