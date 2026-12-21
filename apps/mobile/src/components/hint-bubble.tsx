import { StyleSheet, Text } from "react-native";
import Animated, { FadeInDown, FadeOut } from "react-native-reanimated";

import { SymbolView } from "@/components/symbol";
import { useColors } from "@/lib/theme";

/** The caption under a gesture lesson (`lib/hints.ts`). */
export function HintBubble({ text }: { text: string }) {
  const c = useColors();
  return (
    <Animated.View
      entering={FadeInDown.duration(220)}
      exiting={FadeOut.duration(180)}
      style={[styles.bubble, { backgroundColor: c.primary }]}
      accessibilityLiveRegion="polite"
      accessibilityRole="text"
    >
      <SymbolView
        name="hand.point.up.left.fill"
        size={16}
        tintColor={c.onPrimary}
      />
      <Text style={[styles.text, { color: c.onPrimary }]}>{text}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bubble: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginVertical: 8,
  },
  text: { fontSize: 14, fontWeight: "600" },
});
