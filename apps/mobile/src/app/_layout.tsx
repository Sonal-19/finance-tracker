import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { useColorScheme } from "react-native";
import { usePush } from "@/lib/push";
import { useSession } from "@/lib/session";

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1 },
  },
});

export default function RootLayout() {
  const scheme = useColorScheme();
  const token = useSession((s) => s.token);
  const hydrate = useSession((s) => s.hydrate);
  usePush(!!token);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  // Keep the splash up until we know whether someone is signed in.
  useEffect(() => {
    if (token !== undefined) void SplashScreen.hideAsync();
  }, [token]);

  // Signing out drops every cached answer of the previous user.
  useEffect(() => {
    if (token === null) queryClient.clear();
  }, [token]);

  if (token === undefined) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider value={scheme === "dark" ? DarkTheme : DefaultTheme}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Protected guard={!!token}>
            <Stack.Screen name="(tabs)" />
          </Stack.Protected>
          <Stack.Protected guard={!token}>
            <Stack.Screen name="login" />
          </Stack.Protected>
        </Stack>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
