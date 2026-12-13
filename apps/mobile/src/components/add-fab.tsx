import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { Link, router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { openScan } from "@/components/account-needed";
import { SymbolView } from "@/components/symbol";
import { haptic } from "@/lib/haptics";
import { canScan } from "@/lib/receipt";
import { useColors } from "@/lib/theme";

/** Gap above the tab bar. Inside native tabs the bottom safe-area inset
 * already ends at the top of the tab bar, so this is all that's added. */
const GAP = 14;

/**
 * The floating "+" just above the tab bar, in thumb reach. iOS 26: a clear
 * Liquid Glass circle with a tinted "+" (the system's own glass, which
 * lights up under the finger); before that, and on Android, a filled
 * circle. Tap: new expense (the sheet switches to income). Long press: the
 * AI scan straight into the camera; closing the camera leaves the scan
 * screen's picker, so a photo can be picked instead. Without scanning on
 * this phone, long press adds income. The AI scan's own button is in the
 * nav bar (`useScanButton`).
 */
export function AddFab() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const glass = isLiquidGlassAvailable();
  const scan = canScan();
  const add = (type: "debit" | "credit") => {
    haptic(type === "debit" ? "medium" : "heavy");
    router.push({ pathname: "/add", params: { type } });
  };
  const Shell = glass ? GlassView : View;
  return (
    <View
      pointerEvents="box-none"
      style={[styles.stack, { bottom: insets.bottom + GAP }]}
    >
      {/* A Link so that on iOS the add sheet grows out of this button and
          shrinks back into it (zoom transition). */}
      <Link href={{ pathname: "/add", params: { type: "debit" } }} asChild>
        <Link.AppleZoom>
          <Pressable
            onPressIn={() => haptic("medium")}
            onLongPress={() => {
              if (!scan) return add("credit");
              haptic("heavy");
              openScan({ source: "camera" });
            }}
            delayLongPress={350}
            accessibilityRole="button"
            accessibilityLabel="Add expense"
            accessibilityHint={
              scan
                ? "Long press to scan a bill with the camera"
                : "Long press to add income"
            }
          >
            <Shell
              {...(glass
                ? { glassEffectStyle: "regular" as const, isInteractive: true }
                : {})}
              style={[styles.fab, !glass && { backgroundColor: c.primary }]}
            >
              <SymbolView
                name="plus"
                size={26}
                tintColor={glass ? c.primary : c.onPrimary}
                weight="bold"
              />
            </Shell>
          </Pressable>
        </Link.AppleZoom>
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    position: "absolute",
    right: 20,
    alignItems: "center",
  },
  fab: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
});
