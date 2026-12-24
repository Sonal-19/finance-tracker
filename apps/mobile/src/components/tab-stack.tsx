import { isLiquidGlassAvailable } from "expo-glass-effect";
import { Stack } from "expo-router";

import { IOS } from "@/lib/platform";
import { useColors } from "@/lib/theme";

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
