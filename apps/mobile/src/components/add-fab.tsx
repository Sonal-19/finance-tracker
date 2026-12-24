import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { Link } from "expo-router";
import { useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  makeMutable,
  useAnimatedStyle,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SymbolView } from "@/components/symbol";
import { haptic } from "@/lib/haptics";
import { EASE } from "@/lib/motion";
import { useColors } from "@/lib/theme";

import { FtTabBar } from "../../modules/ft-native";

const GAP = 14;
const SIZE = 60;
const BAR_HALF = 31;
const DOCKED_SCALE = 0.82;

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
    void FtTabBar.watch().then((m) => {
      DOCK.value = m ? 1 : 0;
    });
  }, []);
  return DOCK;
}

export function AddFab() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const glass = isLiquidGlassAvailable();
  const dock = useTabBarDock();
  const Shell = glass ? GlassView : View;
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
