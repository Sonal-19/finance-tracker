import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as QuickActions from "expo-quick-actions";
import {
  type RouterAction,
  useQuickActionRouting,
} from "expo-quick-actions/router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { useColorScheme } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { formatAmount } from "@/lib/format";
import { usePush } from "@/lib/push";
import { useTransactions } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { shareSession, useWidgetSync } from "@/lib/shared";

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1 },
  },
});

/** Work that only makes sense while signed in (needs the query client). */
function SignedIn() {
  useWidgetSync();
  const recent = useTransactions();
  const last = recent.data?.pages[0]?.items.find((t) => t.type === "debit");

  // Home-screen quick actions: the three in app.json (Info.plist) plus a
  // dynamic "repeat the last one" (iOS shows at most four).
  useEffect(() => {
    const items: RouterAction[] = [];
    if (last)
      items.push({
        id: "repeat",
        title: `Repeat ${last.note || last.category.name}`,
        subtitle: formatAmount(last.amount),
        icon: "symbol:arrow.clockwise.circle.fill",
        params: { href: `/add?copy=${last.id}` },
      });
    void QuickActions.setItems(items).catch(() => {});
  }, [last]);
  return null;
}

export default function RootLayout() {
  const scheme = useColorScheme();
  const token = useSession((s) => s.token);
  const hydrate = useSession((s) => s.hydrate);
  usePush(!!token);
  useQuickActionRouting();

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  // Keep the splash up until we know whether someone is signed in.
  useEffect(() => {
    if (token !== undefined) void SplashScreen.hideAsync();
  }, [token]);

  // The widget extension and Siri use the same session; signing out clears
  // every cached answer of the previous user, here and in the widgets.
  useEffect(() => {
    if (token === undefined) return;
    shareSession(token);
    if (token === null) {
      queryClient.clear();
      void QuickActions.setItems([]).catch(() => {});
    }
  }, [token]);

  if (token === undefined) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider value={scheme === "dark" ? DarkTheme : DefaultTheme}>
          {token ? <SignedIn /> : null}
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Protected guard={!!token}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen
                name="add"
                // A widget/shortcut link with other params opens a fresh form.
                getId={({ params }) => JSON.stringify(params ?? {})}
                options={{
                  presentation: "formSheet",
                  sheetAllowedDetents: [0.75, 1],
                  sheetGrabberVisible: true,
                  sheetCornerRadius: 28,
                }}
              />
              <Stack.Screen
                name="transaction/[id]"
                options={{ headerShown: true, title: "" }}
              />
            </Stack.Protected>
            <Stack.Protected guard={!token}>
              <Stack.Screen name="login" />
            </Stack.Protected>
          </Stack>
        </ThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
