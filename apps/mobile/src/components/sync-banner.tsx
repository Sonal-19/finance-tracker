import { withAlpha } from "$/lib/utils/theme";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { SymbolView } from "@/components/symbol";
import { showActionSheet } from "@/lib/action-sheet";
import { haptic } from "@/lib/haptics";
import { discardOp, retryOp, useOutbox } from "@/lib/outbox";
import { useRipple } from "@/lib/press";
import { useColors } from "@/lib/theme";

/**
 * What's waiting to sync: hidden when nothing is. Offline / waiting is
 * informational; a refused change (failed) gets Retry ("Use mine" for an
 * edit someone else changed) or Discard, like the web's sync panel.
 */
export function SyncBanner() {
  const c = useColors();
  const ripple = useRipple();
  const ops = useOutbox((s) => s.ops);
  const online = useOutbox((s) => s.online);
  const syncing = useOutbox((s) => s.syncing);
  const [open, setOpen] = useState(false);
  const failed = ops.filter((o) => o.status === "failed");
  const waiting = ops.length - failed.length;
  if (!ops.length && online) return null;

  const title = failed.length
    ? `${failed.length} change${failed.length === 1 ? "" : "s"} couldn't be saved`
    : !online
      ? waiting
        ? `Offline · ${waiting} waiting to sync`
        : "Offline · showing saved data"
      : syncing
        ? `Syncing ${waiting}…`
        : `${waiting} waiting to sync`;

  const act = (opId: string, label: string, conflict: boolean) => {
    haptic("medium");
    const options = [conflict ? "Use mine" : "Try again", "Discard", "Cancel"];
    showActionSheet(
      {
        title: label,
        options,
        destructiveButtonIndex: 1,
        cancelButtonIndex: 2,
      },
      (i) => {
        if (i === 0) retryOp(opId);
        if (i === 1) discardOp(opId);
      },
    );
  };

  return (
    <View
      style={[
        styles.box,
        {
          backgroundColor: failed.length ? c.destructive : c.card,
          borderColor: c.border,
        },
      ]}
    >
      <Pressable
        android_ripple={ripple}
        style={styles.head}
        disabled={!failed.length}
        onPress={() => setOpen((v) => !v)}
        accessibilityRole={failed.length ? "button" : undefined}
      >
        <SymbolView
          name={
            failed.length
              ? "exclamationmark.triangle.fill"
              : online
                ? "arrow.triangle.2.circlepath"
                : "wifi.slash"
          }
          size={18}
          tintColor={failed.length ? c.onDestructive : c.muted}
        />
        <Text
          style={[
            styles.title,
            { color: failed.length ? c.onDestructive : c.foreground },
          ]}
        >
          {title}
        </Text>
        {failed.length ? (
          <Text style={[styles.more, { color: c.onDestructive }]}>
            {open ? "Hide" : "Review"}
          </Text>
        ) : null}
      </Pressable>
      {open
        ? failed.map((o) => (
            <Pressable
              android_ripple={ripple}
              key={o.opId}
              onPress={() =>
                act(o.opId, o.label, (o.error ?? "").includes("another device"))
              }
              style={[
                styles.item,
                { borderTopColor: withAlpha(c.onDestructive, 0.35) },
              ]}
            >
              <Text
                style={[styles.itemTitle, { color: c.onDestructive }]}
                numberOfLines={1}
              >
                {o.label}
              </Text>
              <Text
                style={[
                  styles.itemSub,
                  { color: withAlpha(c.onDestructive, 0.85) },
                ]}
                numberOfLines={2}
              >
                {o.error}
              </Text>
            </Pressable>
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
  },
  head: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12 },
  title: { flex: 1, fontSize: 15, fontWeight: "500" },
  more: { fontSize: 15, fontWeight: "600" },
  item: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  itemTitle: { fontSize: 15, fontWeight: "600" },
  itemSub: { fontSize: 13 },
});
