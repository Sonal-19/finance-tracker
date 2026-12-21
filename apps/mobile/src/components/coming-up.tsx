import { onColor } from "$/lib/utils/theme";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { SymbolView } from "@/components/symbol";
import { formatSignedAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { pressedStyle, rippleClip, useRipple } from "@/lib/press";
import { useRecurring } from "@/lib/recurring";
import {
  type ComingItem,
  comingUp,
  useComingUpDays,
  useReminders,
  useUpcomingReminders,
} from "@/lib/reminders";
import { useIsGuest } from "@/lib/session";
import { useColors } from "@/lib/theme";

/** Re-renders once a minute so "in 5 min" counts down and items come and
 * go on their own. */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

const MAX = 3;

/**
 * Home's "Coming up" card: whatever needs attention next, decided by time
 * and urgency (see `comingUp`). The most urgent leads in a filled banner
 * when it's due now; nothing coming means no card. The notifications still
 * go out as usual; this is the heads-up before them.
 */
export function ComingUpCard() {
  const c = useColors();
  const iconRipple = useRipple({ borderless: true });
  const guest = useIsGuest();
  const mine = useReminders();
  const rules = useRecurring(!guest);
  const upcoming = useUpcomingReminders();
  const { days } = useComingUpDays();
  const now = useNow();
  if (guest) return null;
  // Nothing within the window: no card at all.
  const items = comingUp(mine.data, rules.data, upcoming.data, days, now);
  if (!items.length) return null;
  const [lead, ...rest] = items;
  if (!lead) return null;
  const urgent = lead.level === "now";
  const fill = lead.type === "credit" ? c.income : c.primary;

  return (
    <View style={[styles.card, { backgroundColor: c.card }]}>
      <View style={styles.head}>
        <Text style={[styles.label, { color: c.muted }]}>
          {urgent ? "NEEDS YOU TODAY" : "COMING UP"}
        </Text>
        <Pressable
          android_ripple={iconRipple}
          hitSlop={10}
          onPress={() => {
            haptic("tap");
            router.push("/reminders");
          }}
        >
          <Text style={{ color: c.primary, fontSize: 14, fontWeight: "600" }}>
            All
          </Text>
        </Pressable>
      </View>
      <Item item={lead} banner={urgent} fill={fill} />
      {rest.slice(0, MAX - 1).map((it) => (
        <Item key={it.key} item={it} />
      ))}
      {items.length > MAX ? (
        <Text style={[styles.more, { color: c.muted }]}>
          +{items.length - MAX} more in the next{" "}
          {days === 1 ? "day" : `${days} days`}
        </Text>
      ) : null}
    </View>
  );
}

function Item(props: { item: ComingItem; banner?: boolean; fill?: string }) {
  const c = useColors();
  const ripple = useRipple();
  const { item } = props;
  const fg = props.banner && props.fill ? onColor(props.fill) : c.foreground;
  const sub = props.banner && props.fill ? fg : c.muted;
  const symbol = item.key.startsWith("r")
    ? "bell.fill"
    : item.type === "credit"
      ? "arrow.down.left.circle.fill"
      : "arrow.triangle.2.circlepath.circle.fill";
  const accent =
    item.level === "now"
      ? c.expense
      : item.level === "soon"
        ? c.primary
        : c.muted;
  return (
    <Pressable
      android_ripple={ripple}
      onPress={() => {
        haptic("tap");
        router.push(item.href as never);
      }}
      style={({ pressed }) => [
        styles.item,
        props.banner && { backgroundColor: props.fill, borderRadius: 14 },
        rippleClip,
        pressedStyle(pressed, 0.75),
      ]}
    >
      <SymbolView
        name={symbol}
        size={26}
        tintColor={props.banner ? fg : accent}
      />
      <View style={styles.text}>
        <Text style={[styles.title, { color: fg }]} numberOfLines={1}>
          {item.title}
        </Text>
        <Text style={{ color: sub, fontSize: 13 }} numberOfLines={1}>
          {[item.when, item.detail].filter(Boolean).join(" · ")}
        </Text>
      </View>
      {item.amount && item.type ? (
        <Text
          style={[
            styles.amount,
            {
              color: props.banner
                ? fg
                : item.type === "credit"
                  ? c.income
                  : c.expense,
            },
          ]}
        >
          {formatSignedAmount(item.amount, item.type)}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, padding: 12, gap: 4 },
  head: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 4,
    paddingBottom: 4,
  },
  label: { fontSize: 12, fontWeight: "700", letterSpacing: 0.4 },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 16, fontWeight: "600" },
  amount: { fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] },
  more: { fontSize: 13, paddingHorizontal: 10, paddingTop: 2 },
});
