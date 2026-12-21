import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { NativeProgress } from "@/components/native/progress";
import { SymbolView } from "@/components/symbol";
import { formatAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { pressedStyle, rippleClip, useRipple } from "@/lib/press";
import { useColors } from "@/lib/theme";

type Cat = {
  id: number;
  name: string;
  color: string | null;
  total: number;
};

/** How many categories get their own bar; the rest share "Other". */
const TOP = 3;

/**
 * Home: where this month's money went. The three biggest spending
 * categories and "Other" for the rest, each with a native progress bar of
 * its share (the total is the hero card's "Spent this month"). A tap opens
 * the Transactions tab with the whole breakdown. Nothing before the first
 * expense of the month.
 */
/** `categories`: this month's spending by category (`expenseByCategory`). */
export function TopCategories(props: { categories: Cat[] | undefined }) {
  const c = useColors();
  const ripple = useRipple();
  const spent = (props.categories ?? []).filter((x) => x.total > 0);
  if (!spent.length) return null;
  const total = spent.reduce((s, x) => s + x.total, 0);
  const rest = spent.slice(TOP).reduce((s, x) => s + x.total, 0);
  const rows = [
    ...spent.slice(0, TOP).map((x) => ({
      key: String(x.id),
      name: x.name,
      color: x.color ?? c.primary,
      total: x.total,
    })),
    ...(rest > 0
      ? [{ key: "other", name: "Other", color: c.muted, total: rest }]
      : []),
  ];
  return (
    <Pressable
      android_ripple={ripple}
      accessibilityRole="button"
      accessibilityLabel={`Top categories this month: ${rows
        .map((r) => `${r.name} ${formatAmount(r.total)}`)
        .join(", ")}. Open transactions`}
      onPress={() => {
        haptic("tap");
        router.push("/transactions");
      }}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: c.card },
        rippleClip,
        pressedStyle(pressed, 0.7),
      ]}
    >
      <View style={styles.head}>
        <Text style={[styles.title, { color: c.muted }]}>
          TOP CATEGORIES · THIS MONTH
        </Text>
        <SymbolView name="chevron.right" size={13} tintColor={c.muted} />
      </View>
      {rows.map((r) => {
        const share = r.total / total;
        return (
          <View key={r.key} style={styles.row}>
            <View style={styles.line}>
              <View style={[styles.dot, { backgroundColor: r.color }]} />
              <Text
                style={[styles.name, { color: c.foreground }]}
                numberOfLines={1}
              >
                {r.name}
              </Text>
              <Text style={[styles.amount, { color: c.foreground }]}>
                {formatAmount(r.total)}
              </Text>
              <Text style={[styles.pct, { color: c.muted }]}>
                {Math.round(share * 100)}%
              </Text>
            </View>
            <NativeProgress value={share} color={r.color} />
          </View>
        );
      })}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, padding: 16, gap: 14 },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { fontSize: 12, fontWeight: "600", letterSpacing: 0.3 },
  row: { gap: 6 },
  line: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  name: { flex: 1, fontSize: 15 },
  amount: { fontSize: 15, fontWeight: "600", fontVariant: ["tabular-nums"] },
  pct: {
    width: 40,
    textAlign: "right",
    fontSize: 13,
    fontVariant: ["tabular-nums"],
  },
});
