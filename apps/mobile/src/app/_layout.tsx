import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import * as QuickActions from "expo-quick-actions";
import {
  type RouterAction,
  useQuickActionRouting,
} from "expo-quick-actions/router";
import type { NativeStackNavigationOptions } from "expo-router";
import {
  DarkTheme,
  DefaultTheme,
  router,
  Stack,
  ThemeProvider,
  usePathname,
} from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { useColorScheme } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { forgetCache, persistOptions, queryClient } from "@/lib/cache";
import { useChatSocket } from "@/lib/chat";
import { formatAmount } from "@/lib/format";
import { clearOutbox } from "@/lib/outbox";
import { usePush } from "@/lib/push";
import { useTransactions } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { shareSession, useWidgetSync } from "@/lib/shared";

SplashScreen.preventAutoHideAsync();

/** Live chat: only with an account. */
function ChatSocket() {
  useChatSocket(true);
  return null;
}

/** Work for anyone using the app, with or without an account (widgets and
 * quick actions read the same hooks, which answer from the device then). */
function InApp() {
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

/** Form sheets for the manage screens' add / edit forms. */
const sheet: NativeStackNavigationOptions = {
  presentation: "formSheet",
  sheetAllowedDetents: [0.75, 1],
  sheetGrabberVisible: true,
  sheetCornerRadius: 28,
};

/** A pushed list screen with an iOS large title. */
const list = (title: string): NativeStackNavigationOptions => ({
  title,
  headerShown: true,
  headerLargeTitle: true,
  headerLargeTitleShadowVisible: false,
  headerShadowVisible: false,
  headerBackButtonDisplayMode: "minimal",
});

export default function RootLayout() {
  const scheme = useColorScheme();
  const token = useSession((s) => s.token);
  const guest = useSession((s) => s.guest);
  const inApp = !!token || guest;
  const hydrate = useSession((s) => s.hydrate);
  usePush(!!token);
  useQuickActionRouting();

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  // Signed out with no account-free data: start on the welcome pages (the
  // router's own fallback for a protected "/" would be the sign-in screen).
  const path = usePathname();
  useEffect(() => {
    if (token === null && !guest && path === "/login" && !router.canGoBack())
      router.replace("/welcome");
  }, [token, guest, path]);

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
      void forgetCache();
      clearOutbox();
      void QuickActions.setItems([]).catch(() => {});
    }
  }, [token]);

  if (token === undefined) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={persistOptions}
      >
        <ThemeProvider value={scheme === "dark" ? DarkTheme : DefaultTheme}>
          {inApp ? <InApp /> : null}
          {token ? <ChatSocket /> : null}
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Protected guard={inApp}>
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
              <Stack.Screen
                name="accounts/index"
                options={list("Payment methods")}
              />
              <Stack.Screen name="accounts/edit" options={sheet} />
              <Stack.Screen
                name="categories/index"
                options={list("Categories")}
              />
              <Stack.Screen name="categories/edit" options={sheet} />
              <Stack.Screen name="books/index" options={list("Books")} />
              <Stack.Screen name="books/edit" options={sheet} />
              <Stack.Screen name="budgets/index" options={list("Budgets")} />
              <Stack.Screen name="budgets/edit" options={sheet} />
            </Stack.Protected>
            {/* Other people and the server: only with an account. */}
            <Stack.Protected guard={!!token}>
              <Stack.Screen
                name="bill"
                options={{ ...sheet, sheetAllowedDetents: [1] }}
              />
              <Stack.Screen name="settle" options={sheet} />
              <Stack.Screen name="person/new" options={sheet} />
              <Stack.Screen name="person/[id]" options={list("")} />
              <Stack.Screen name="group/[id]" options={list("")} />
              <Stack.Screen
                name="chat/[key]"
                options={{
                  headerShown: true,
                  title: "",
                  headerBackButtonDisplayMode: "minimal",
                  // The balance strip sits right under the header.
                  headerTransparent: false,
                  headerShadowVisible: false,
                }}
              />
            </Stack.Protected>
            <Stack.Protected guard={!token && !guest}>
              <Stack.Screen
                name="welcome"
                options={{ animation: "none", statusBarStyle: "light" }}
              />
            </Stack.Protected>
            <Stack.Protected guard={!token}>
              {/* From the app (no account yet) it's a sheet over it. */}
              <Stack.Screen
                name="login"
                options={guest ? { presentation: "modal" } : undefined}
              />
            </Stack.Protected>
          </Stack>
        </ThemeProvider>
      </PersistQueryClientProvider>
    </GestureHandlerRootView>
  );
}
