import { Pressable, StyleSheet, Text, View } from "react-native";
import { SymbolView } from "@/components/symbol";
import { useColors } from "@/lib/theme";

/** "Picked up where you left off. Start over" over a restored draft. */
export function RestoredBanner({ onStartOver }: { onStartOver: () => void }) {
  const c = useColors();
  return (
    <View style={[styles.wrap, { backgroundColor: c.card }]}>
      <SymbolView
        name="arrow.counterclockwise"
        size={16}
        tintColor={c.primary}
      />
      <Text style={[styles.text, { color: c.muted }]} numberOfLines={1}>
        Picked up where you left off.
      </Text>
      <Pressable hitSlop={10} onPress={onStartOver} accessibilityRole="button">
        <Text style={[styles.btn, { color: c.primary }]}>Start over</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  text: { flex: 1, fontSize: 14 },
  btn: { fontSize: 14, fontWeight: "600" },
});
