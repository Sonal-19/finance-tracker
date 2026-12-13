import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { Link, router } from "expo-router";
import { useRef } from "react";
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import Animated, {
  makeMutable,
  type SharedValue,
  useAnimatedStyle,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { openScan } from "@/components/account-needed";
import { SymbolView } from "@/components/symbol";
import { haptic } from "@/lib/haptics";
import { canScan } from "@/lib/receipt";
import { useColors } from "@/lib/theme";

/** Gap above the tab bar. Inside native tabs the bottom safe-area inset
 * already ends at the top of the tab bar, so this is all that's added. */
const GAP = 14;
const SIZE = 60;
/** Half the tab bar's height: its middle is this far under the inset line,
 * and the minimized bar's button sits on that same line. */
const BAR_HALF = 31;
/** Docked, the "+" shrinks to the minimized bar button's size. */
const DOCKED_SCALE = 0.82;
/** Points of scrolling one way before the dock flips, like UIKit's. */
const FLIP = 12;

/**
 * iOS minimizes the tab bar once a list scrolls down
 * (`minimizeBehavior="onScrollDown"`) and, on iOS 27, brings it back only
 * at the top (scrolling up mid-list leaves it small), but doesn't say when.
 * This follows the same rule from the list's own scroll so the "+" drops
 * into the bar's row beside the minimized bar and rises with it again. Pass
 * `onScroll` to the screen's list (with `scrollEventThrottle={16}`) and
 * `dock` to `AddFab`. Does nothing where the bar never minimizes. Tapping
 * the minimized bar also expands it, which can't be seen from here.
 */
/** One for the app, like the tab bar it follows: a bar minimized on one
 * tab stays minimized on the next. */
const DOCK = makeMutable(0);

export function useFabDock() {
  const dock = DOCK;
  const last = useRef(0);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!isLiquidGlassAvailable()) return;
    const { contentOffset, contentInset } = e.nativeEvent;
    const y = contentOffset.y;
    const dy = y - last.current;
    last.current = y;
    const top = -(contentInset?.top ?? 0);
    if (y <= top + 2) dock.value = 0;
    else if (dy > 0 && y > top + FLIP) dock.value = 1;
  };
  return { dock, onScroll };
}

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
export function AddFab({ dock }: { dock?: SharedValue<number> }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const glass = isLiquidGlassAvailable();
  const scan = canScan();
  const add = (type: "debit" | "credit") => {
    haptic(type === "debit" ? "medium" : "heavy");
    router.push({ pathname: "/add", params: { type } });
  };
  const Shell = glass ? GlassView : View;
  // Docked: centred on the minimized bar's line, at its button's size.
  const drop = GAP + SIZE / 2 + BAR_HALF;
  const moved = useAnimatedStyle(() => {
    const d = dock?.value ?? 0;
    const spring = { damping: 18, stiffness: 180 };
    return {
      transform: [
        { translateY: withSpring(d * drop, spring) },
        { scale: withSpring(1 - d * (1 - DOCKED_SCALE), spring) },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[styles.stack, { bottom: insets.bottom + GAP }, moved]}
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
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stack: {
    position: "absolute",
    right: 20,
    alignItems: "center",
  },
  fab: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
});
