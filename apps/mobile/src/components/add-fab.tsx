import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

/**
 * The floating "+" above the tab bar (Liquid Glass on iOS 26+).
 * Tap: new expense. Long press: new income.
 */
export function AddFab() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const glass = isLiquidGlassAvailable();
  const open = (type: "debit" | "credit") => {
    haptic(type === "debit" ? "medium" : "heavy");
    router.push({ pathname: "/add", params: { type } });
  };
  const Shell = glass ? GlassView : View;
  return (
    <Pressable
      onPress={() => open("debit")}
      onLongPress={() => open("credit")}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityLabel="Add expense"
      accessibilityHint="Long press to add income"
      style={[styles.wrap, { bottom: insets.bottom + 70 }]}
    >
      <Shell
        {...(glass
          ? {
              glassEffectStyle: "regular" as const,
              isInteractive: true,
              tintColor: c.primary,
            }
          : {})}
        style={[styles.fab, !glass && { backgroundColor: c.primary }]}
      >
        <SymbolView name="plus" size={26} tintColor="#fff" weight="bold" />
      </Shell>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", right: 20 },
  fab: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
});
