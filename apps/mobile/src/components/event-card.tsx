import { router } from "expo-router";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";

import { EntityIcon, Meter } from "@/components/ui";
import { useActiveEvent, useSetEventActive } from "@/lib/events";
import { formatAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { pressedStyle, rippleClip, useRipple } from "@/lib/press";
import { useColors } from "@/lib/theme";

/**
 * Home's event card: only while an event is running. With none there is
 * no card at all (no "no event" state), since it would mean nothing.
 */
export function EventCard() {
  const c = useColors();
  const ripple = useRipple();
  const event = useActiveEvent();
  const setActive = useSetEventActive();
  if (!event) return null;
  const left = event.budget ? event.budget - event.spent : null;

  return (
    <Pressable
      onPress={() => {
        haptic("tap");
        router.push(`/events/edit?id=${event.id}`);
      }}
      onLongPress={() => {
        haptic("medium");
        Alert.alert(
          `End ${event.name}?`,
          "New entries stop being tagged to it.",
          [
            { text: "Cancel", style: "cancel" },
            {
              text: "End event",
              style: "destructive",
              onPress: () => setActive.mutate({ id: event.id, active: false }),
            },
          ],
        );
      }}
      android_ripple={ripple}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: c.card },
        rippleClip,
        pressedStyle(pressed, 0.8),
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${event.name}, ${formatAmount(event.spent)} spent`}
    >
      <View style={styles.head}>
        <EntityIcon icon={event.icon} color={event.color} size={36} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.label, { color: c.muted }]}>HAPPENING NOW</Text>
          <Text
            style={[styles.name, { color: c.foreground }]}
            numberOfLines={1}
          >
            {event.name}
          </Text>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={[styles.amount, { color: c.expense }]}>
            {formatAmount(event.spent)}
          </Text>
          <Text style={{ color: c.muted, fontSize: 12 }}>
            {event.count} {event.count === 1 ? "entry" : "entries"}
          </Text>
        </View>
      </View>
      {event.budget && left !== null ? (
        <View style={{ gap: 6 }}>
          <Meter value={event.spent} max={event.budget} />
          <Text
            style={{
              color: left < 0 ? c.expense : c.muted,
              fontSize: 12,
              fontVariant: ["tabular-nums"],
            }}
          >
            {left < 0
              ? `${formatAmount(-left)} over the ${formatAmount(event.budget)} budget`
              : `${formatAmount(left)} left of ${formatAmount(event.budget)}`}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, padding: 14, gap: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  label: { fontSize: 11, fontWeight: "700", letterSpacing: 0.6 },
  name: { fontSize: 17, fontWeight: "600" },
  amount: { fontSize: 17, fontWeight: "700", fontVariant: ["tabular-nums"] },
});
