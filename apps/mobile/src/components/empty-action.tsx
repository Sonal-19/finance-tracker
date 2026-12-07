import { type Href, router } from "expo-router";
import { Pressable, StyleSheet, Text } from "react-native";
import { type SFSymbol, SymbolView } from "@/components/symbol";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

/**
 * The next step under an empty state ("No bills yet" → "Add a bill"), so
 * an empty screen is never a dead end. Give `href` to open a screen, or
 * `onPress` for anything else.
 */
export function EmptyAction(props: {
  label: string;
  icon?: SFSymbol;
  href?: Href;
  onPress?: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => {
        haptic("tap");
        if (props.onPress) props.onPress();
        else if (props.href) router.push(props.href);
      }}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: c.primary, opacity: pressed ? 0.85 : 1 },
      ]}
    >
      <SymbolView
        name={props.icon ?? "plus"}
        size={16}
        tintColor={c.onPrimary}
      />
      <Text style={[styles.text, { color: c.onPrimary }]}>{props.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 10,
    marginTop: 4,
    marginBottom: 8,
  },
  text: { fontSize: 15, fontWeight: "600" },
});
