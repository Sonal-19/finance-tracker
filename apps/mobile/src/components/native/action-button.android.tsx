import { Pressable, StyleSheet, Text } from "react-native";

import { SymbolView } from "@/components/symbol";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

import type { ActionButtonProps } from "./action-button";

/** A tonal card button with a tinted icon (Material 3 feel). */
export function ActionButton(p: ActionButtonProps) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      android_ripple={{ color: c.border }}
      onPress={() => {
        haptic("medium");
        p.onPress();
      }}
      style={[
        styles.button,
        p.stacked && styles.stacked,
        { backgroundColor: c.card },
        p.style,
      ]}
    >
      <SymbolView
        name={p.symbol}
        size={p.stacked ? 24 : 22}
        tintColor={p.color}
      />
      <Text style={[styles.text, { color: c.foreground }]}>{p.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    height: 56,
    borderRadius: 18,
    overflow: "hidden",
  },
  stacked: { flexDirection: "column", gap: 4, height: 68, borderRadius: 22 },
  text: { fontSize: 16, fontWeight: "600" },
});
