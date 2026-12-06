import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { SymbolView } from "@/components/symbol";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { openScan } from "@/components/account-needed";
import { GLOW } from "@/components/scan/geometry";
import { haptic } from "@/lib/haptics";
import { canScan } from "@/lib/receipt";
import { useColors } from "@/lib/theme";

/** Gap above the tab bar. Inside native tabs the bottom safe-area inset
 * already ends at the top of the tab bar, so this is all that's added. */
const GAP = 14;

/**
 * The floating buttons just above the tab bar, in thumb reach:
 * "+" (Liquid Glass on iOS 26+; tap: new expense, long press: new income)
 * and above it the AI scan button (a photo of a bill → a filled-in entry).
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
    <View
      pointerEvents="box-none"
      style={[styles.stack, { bottom: insets.bottom + GAP }]}
    >
      {canScan() ? <AiButton /> : null}
      <Pressable
        onPress={() => open("debit")}
        onLongPress={() => open("credit")}
        delayLongPress={350}
        accessibilityRole="button"
        accessibilityLabel="Add expense"
        accessibilityHint="Long press to add income"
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
          <SymbolView
            name="plus"
            size={26}
            tintColor={c.onPrimary}
            weight="bold"
          />
        </Shell>
      </Pressable>
    </View>
  );
}

/** Smaller, with the AI glow as a ring, so it reads as "the smart one". */
function AiButton() {
  const c = useColors();
  return (
    <Pressable
      onPress={() => {
        haptic("tap");
        openScan();
      }}
      onLongPress={() => {
        haptic("medium");
        openScan({ source: "photos" });
      }}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityLabel="Scan a bill with AI"
      accessibilityHint="Long press to pick a photo"
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.92 : 1 }] })}
    >
      <LinearGradient
        colors={[...GLOW]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.ring}
      >
        <View style={[styles.ai, { backgroundColor: c.card }]}>
          <SymbolView name="sparkles" size={20} tintColor={GLOW[1]} />
        </View>
      </LinearGradient>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stack: {
    position: "absolute",
    right: 20,
    alignItems: "center",
    gap: 12,
  },
  fab: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  ring: {
    width: 48,
    height: 48,
    borderRadius: 24,
    padding: 2.5,
    boxShadow: "0 4px 14px rgba(163,92,255,0.35)",
  },
  ai: {
    flex: 1,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
});
