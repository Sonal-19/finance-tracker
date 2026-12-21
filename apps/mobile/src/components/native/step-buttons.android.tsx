import { Pressable, StyleSheet, View } from "react-native";

import { SymbolView } from "@/components/symbol";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

import type { StepButtonsProps } from "./step-buttons";

/** Material tonal icon buttons for ‹ ›, in the app's colours. */
export function StepButtons(p: StepButtonsProps) {
  const c = useColors();
  const one = (
    icon: "chevron.left" | "chevron.right",
    label: string,
    on: boolean,
    fn: () => void,
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={!on}
      android_ripple={{ color: c.border, borderless: true }}
      onPress={() => {
        haptic("select");
        fn();
      }}
      style={[
        styles.button,
        { backgroundColor: c.card, opacity: on ? 1 : 0.4 },
      ]}
    >
      <SymbolView name={icon} size={20} tintColor={p.color as string} />
    </Pressable>
  );
  return (
    <View style={[styles.row, p.style]}>
      {one("chevron.left", p.prevLabel, p.canPrev ?? true, p.onPrev)}
      {one("chevron.right", p.nextLabel, p.canNext ?? true, p.onNext)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 10 },
  button: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
});
