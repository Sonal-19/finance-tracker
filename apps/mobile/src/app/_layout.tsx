import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import * as QuickActions from "expo-quick-actions";
import {
  type RouterAction,
  useQuickActionRouting,
} from "expo-quick-actions/router";
import {
  DarkTheme,
  DefaultTheme,
  type NativeStackNavigationOptions,
  router,
  Stack,
  type Theme,
  ThemeProvider,
  usePathname,
} from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useMemo, useRef } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { ActionSheetHost } from "@/components/action-sheet-host";
import { ForceUpdate } from "@/components/force-update";
import { OwlSplash } from "@/components/owl";
import { PromptHost } from "@/components/prompt-host";
import { forgetGuestAvatar } from "@/lib/avatar";
import { clearBookScope } from "@/lib/book-scope";
import { forgetCache, persistOptions, queryClient } from "@/lib/cache";
import { useChatSocket } from "@/lib/chat";
import { clearDrafts } from "@/lib/drafts";
import { formatAmount } from "@/lib/format";
import { useIntentInbox, usePendingOpen } from "@/lib/intent-inbox";
import { clearOutbox } from "@/lib/outbox";
import { ANDROID, IOS } from "@/lib/platform";
import { usePush } from "@/lib/push";
import { useTransactions } from "@/lib/queries";
import { forgetReceiptImage } from "@/lib/receipt";
import { useSession } from "@/lib/session";
import { forgetSharedReceipt, useSharedReceipt } from "@/lib/share-in";
import { shareSession, useWidgetSync } from "@/lib/shared";
import { useColors } from "@/lib/theme";
import { useThemeSync } from "@/lib/theme-sync";

SplashScreen.preventAutoHideAsync();

export const unstable_settings = { initialRouteName: "(tabs)" };

function ChatSocket() {
  useChatSocket(true);
  return null;
}

function InApp() {
  useWidgetSync();
  usePendingOpen();
  useIntentInbox();
  const recent = useTransactions();
  const last = recent.data?.pages[0]?.items.find((t) => t.type === "debit");

  useEffect(() => {
    const items: RouterAction[] = [];
    if (ANDROID)
      items.push(
        {
          id: "expense",
          title: "Add Expense",
          params: { href: "/add?type=debit" },
        },
        {
          id: "scan",
          title: "Scan Receipt",
          params: { href: "/scan?source=camera" },
        },
        {
          id: "income",
          title: "Add Income",
          params: { href: "/add?type=credit" },
        },
      );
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

const sheet: NativeStackNavigationOptions = ANDROID
  ? {
      presentation: "formSheet",
      sheetAllowedDetents: "fitToContents",
      sheetElevation: 24,
      // With react-native-screens' animated resize a sheet never grows back after it shrank.
      sheetResizeAnimationEnabled: false,
    }
  : {
      presentation: "formSheet",
      sheetAllowedDetents: [1],
      sheetGrabberVisible: true,
      sheetCornerRadius: 28,
    };

const list = (title: string): NativeStackNavigationOptions => ({
  title,
  headerShown: true,
  headerLargeTitle: true,
  headerLargeTitleShadowVisible: false,
  headerShadowVisible: false,
  headerBackButtonDisplayMode: "minimal",
});

const zoomed = (title: string): NativeStackNavigationOptions =>
  IOS
    ? {
        title: "",
        headerShown: true,
        headerLargeTitle: false,
        headerShadowVisible: false,
        headerBackButtonDisplayMode: "minimal",
      }
    : list(title);

const link: NativeStackNavigationOptions = {
  headerShown: true,
  title: "",
  headerBackButtonDisplayMode: "minimal",
  headerShadowVisible: false,
};

export default function RootLayout() {
  const token = useSession((s) => s.token);
  const guest = useSession((s) => s.guest);
  const inApp = !!token || guest;
  const hydrate = useSession((s) => s.hydrate);
  usePush(!!token);
  useQuickActionRouting();
  useThemeSync(!!token);
  const c = useColors();
  const navTheme = useMemo<Theme>(() => {
    const base = c.dark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: c.primary,
        background: c.background,
        card: c.dark ? c.card : c.background,
        text: c.foreground,
        border: c.border,
        notification: c.destructive,
      },
    };
  }, [c]);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const path = usePathname();
  useEffect(() => {
    if (token === null && !guest && path === "/login" && !router.canGoBack())
      router.replace("/welcome");
  }, [token, guest, path]);

  useEffect(() => {
    if (token !== undefined) void SplashScreen.hideAsync();
  }, [token]);

  const hadToken = useRef(false);
  useEffect(() => {
    if (token === undefined) return;
    shareSession(token, token === null && hadToken.current);
    if (token === null) {
      void forgetCache();
      clearOutbox();
      if (hadToken.current) clearBookScope();
      if (hadToken.current) forgetGuestAvatar();
      if (hadToken.current)
        clearDrafts((v) => {
          for (const u of (v as { photos?: string[] }).photos ?? [])
            forgetReceiptImage(u);
        });
      void QuickActions.setItems([]).catch(() => {});
      if (hadToken.current) forgetSharedReceipt();
    }
    hadToken.current = !!token;
  }, [token]);
  useSharedReceipt();

  if (token === undefined) return <OwlSplash ready={false} />;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={persistOptions}
      >
        <ThemeProvider value={navTheme}>
          {inApp ? <InApp /> : null}
          {token ? <ChatSocket /> : null}
          {/* Every screen sets its bar style: one screen's "light" otherwise stays after it on Android. */}
          <Stack
            screenOptions={{
              headerShown: false,
              statusBarStyle: c.dark ? "light" : "dark",
            }}
          >
            <Stack.Screen name="s/[token]" options={link} />
            <Stack.Screen name="p/[token]" options={link} />
            <Stack.Protected guard={inApp}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen
                name="add"
                getId={({ params }) => JSON.stringify(params ?? {})}
                options={({ route }) =>
                  ANDROID
                    ? sheet
                    : {
                        ...sheet,
                        headerShown: true,
                        headerTransparent: true,
                        title: (route.params as { id?: string } | undefined)?.id
                          ? "Edit transaction"
                          : "New transaction",
                        headerShadowVisible: false,
                        headerTitleStyle: { color: c.foreground },
                      }
                }
              />
              <Stack.Screen
                name="scan"
                options={{
                  presentation: "fullScreenModal",
                  animation: "fade",
                  statusBarStyle: "light",
                }}
              />
              <Stack.Screen name="share-card" options={sheet} />
              <Stack.Screen
                name="transaction/[id]"
                options={{ headerShown: true, title: "" }}
              />
              <Stack.Screen
                name="accounts/index"
                options={zoomed("Payment methods")}
              />
              <Stack.Screen name="accounts/edit" options={sheet} />
              <Stack.Screen
                name="categories/index"
                options={zoomed("Categories")}
              />
              <Stack.Screen name="categories/edit" options={sheet} />
              <Stack.Screen name="settings" options={zoomed("Settings")} />
              <Stack.Screen name="month" options={zoomed("Spending")} />
              <Stack.Screen name="avatar" options={sheet} />
              <Stack.Screen
                name="crop"
                options={{
                  presentation: "fullScreenModal",
                  animation: "fade",
                  statusBarStyle: "light",
                }}
              />
              <Stack.Screen name="books/index" options={zoomed("Books")} />
              <Stack.Screen name="books/edit" options={sheet} />
              <Stack.Screen name="books/[id]" options={zoomed("")} />
              <Stack.Screen name="budgets/index" options={zoomed("Budgets")} />
              <Stack.Screen name="budgets/edit" options={sheet} />
              <Stack.Screen
                name="recurring/index"
                options={zoomed("Recurring")}
              />
              <Stack.Screen
                name="reminders/index"
                options={zoomed("Reminders")}
              />
            </Stack.Protected>
            <Stack.Protected guard={!!token}>
              <Stack.Screen name="events/index" options={zoomed("Events")} />
              <Stack.Screen name="events/edit" options={sheet} />
              <Stack.Screen name="bill" options={sheet} />
              <Stack.Screen name="settle" options={sheet} />
              <Stack.Screen name="payment" options={sheet} />
              <Stack.Screen
                name="attachments"
                options={{
                  presentation: "fullScreenModal",
                  animation: "fade",
                  statusBarStyle: "light",
                }}
              />
              <Stack.Screen name="person/new" options={sheet} />
              <Stack.Screen name="chat/new" options={sheet} />
              <Stack.Screen name="person/link" options={sheet} />
              <Stack.Screen name="recurring/edit" options={sheet} />
              <Stack.Screen name="recurring/share" options={sheet} />
              <Stack.Screen name="reminders/edit" options={sheet} />
              <Stack.Screen
                name="notifications"
                options={list("Notifications")}
              />
              <Stack.Screen name="books/link" options={sheet} />
              <Stack.Screen name="person/[id]" options={zoomed("")} />
              <Stack.Screen name="group/[id]" options={zoomed("")} />
              <Stack.Screen
                name="chat/[key]"
                options={{
                  headerShown: true,
                  title: "",
                  headerBackButtonDisplayMode: "minimal",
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
              <Stack.Screen
                name="login"
                options={guest ? { presentation: "modal" } : undefined}
              />
            </Stack.Protected>
          </Stack>
          <ActionSheetHost />
          <PromptHost />
          <ForceUpdate />
          <OwlSplash ready />
        </ThemeProvider>
      </PersistQueryClientProvider>
    </GestureHandlerRootView>
  );
}
