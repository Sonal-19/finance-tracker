import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { Link } from "expo-router";
import { useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  makeMutable,
  useAnimatedStyle,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SymbolView } from "@/components/symbol";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";
import { FtTabBar } from "../../modules/ft-native";

/** Gap above the tab bar. Inside native tabs the bottom safe-area inset
 * already ends at the top of the tab bar, so this is all that's added. */
const GAP = 14;
const SIZE = 60;
/** Half the tab bar's height: its middle is this far under the inset line,
 * and the minimized bar's button sits on that same line. */
const BAR_HALF = 31;
/** Moving with the bar: UIKit's ease-in-out over about the bar's own
 * morph time, so it glides with no bounce or overshoot. */
const EASE = { duration: 380, easing: Easing.bezier(0.42, 0, 0.58, 1) };
/** Docked, the "+" shrinks to the minimized bar button's size. */
const DOCKED_SCALE = 0.82;

/**
 * Where the "+" sits: 0 above the tab bar, 1 docked in the bar's row beside
 * the minimized bar (iOS 26+ minimizes it on scrolling down). One value for
 * the app, like the bar itself, which stays minimized across tabs. Driven by
 * `FtTabBar` (modules/ft-native/ios/TabBar): the bar's real state, so
 * expanding it by tapping the small bar moves the "+" too. Android and
 * builds without the module never dock.
 */
const DOCK = makeMutable(0);
let subscribed = false;

function useTabBarDock() {
  useEffect(() => {
    if (!FtTabBar || !isLiquidGlassAvailable()) return;
    if (!subscribed) {
      subscribed = true;
      FtTabBar.addListener("onChange", (e) => {
        DOCK.value = e.minimized ? 1 : 0;
      });
    }
    // Each "+" that mounts makes sure the module watches the current bar
    // (the tabs are rebuilt after signing in or out).
    void FtTabBar.watch().then((m) => {
      DOCK.value = m ? 1 : 0;
    });
  }, []);
  return DOCK;
}

/**
 * The floating "+" just above the tab bar, in thumb reach. iOS 26: a clear
 * Liquid Glass circle with a tinted "+" (the system's own glass, which
 * lights up under the finger); before that, and on Android, a filled
 * circle. Tap: new expense (the sheet switches to income). No long press:
 * the AI scan (and its hold for the camera) is the nav bar's sparkle
 * (`useScanButton`). Follows the tab bar down when it minimizes.
 */
export function AddFab() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const glass = isLiquidGlassAvailable();
  const dock = useTabBarDock();
  const Shell = glass ? GlassView : View;
  // Docked: centred on the minimized bar's line, at its button's size.
  const drop = GAP + SIZE / 2 + BAR_HALF;
  const moved = useAnimatedStyle(() => {
    const d = dock.value;
    return {
      transform: [
        { translateY: withTiming(d * drop, EASE) },
        { scale: withTiming(1 - d * (1 - DOCKED_SCALE), EASE) },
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
            accessibilityRole="button"
            accessibilityLabel="Add expense"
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
