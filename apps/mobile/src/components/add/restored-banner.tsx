import { StyleSheet, Text, View } from "react-native";

import { NativeButton } from "@/components/native/button";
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
      <NativeButton
        variant="plain"
        size="small"
        label="Start over"
        onPress={onStartOver}
      />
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
});
