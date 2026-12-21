import { isLiquidGlassAvailable } from "expo-glass-effect";
import { Stack } from "expo-router";

import { IOS } from "@/lib/platform";
import { useColors } from "@/lib/theme";

/**
 * Each tab is its own native stack, so its screen gets the system nav bar:
 * an iOS large title that shrinks into the bar on scroll, and buttons set
 * with `Stack.Toolbar` (Liquid Glass circles on iOS 26, Material icons on
 * Android). On iOS 26 the bar is transparent and the content scrolls under
 * it with the system's soft edge; the screen's root list needs
 * `contentInsetAdjustmentBehavior="automatic"`.
 */
const glass = IOS && isLiquidGlassAvailable();

export function TabStack(props: { title: string }) {
  const c = useColors();
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerLargeTitle: IOS,
        headerTransparent: glass,
        headerLargeTitleShadowVisible: false,
        headerShadowVisible: false,
        headerBackButtonDisplayMode: "minimal",
        headerTintColor: c.primary,
        headerTitleStyle: { color: c.foreground },
        headerLargeTitleStyle: { color: c.foreground },
        headerStyle: glass ? undefined : { backgroundColor: c.background },
        contentStyle: { backgroundColor: c.background },
      }}
    >
      <Stack.Screen name="index" options={{ title: props.title }} />
    </Stack>
  );
}
