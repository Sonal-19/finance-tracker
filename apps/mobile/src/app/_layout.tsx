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
import { clearOutbox } from "@/lib/outbox";
import { ANDROID, IOS } from "@/lib/platform";
import { usePush } from "@/lib/push";
import { useTransactions } from "@/lib/queries";
import { forgetReceiptImage } from "@/lib/receipt";
import { useSession } from "@/lib/session";
import { forgetSharedReceipt, useSharedReceipt } from "@/lib/share-in";
import {
  shareSession,
  useIntentInbox,
  usePendingOpen,
  useWidgetSync,
} from "@/lib/shared";
import { useColors } from "@/lib/theme";
import { useThemeSync } from "@/lib/theme-sync";

SplashScreen.preventAutoHideAsync();

/** A link that opens the app (widget, Control Center, Shortcuts:
 * `financetracker://add`) still gets the tabs underneath, so the add form is
 * a sheet over Home rather than a bare full-screen page under the status bar. */
export const unstable_settings = { initialRouteName: "(tabs)" };

/** Live chat: only with an account. */
function ChatSocket() {
  useChatSocket(true);
  return null;
}

/** Work for anyone using the app, with or without an account (widgets and
 * quick actions read the same hooks, which answer from the device then). */
function InApp() {
  useWidgetSync();
  usePendingOpen();
  useIntentInbox();
  const recent = useTransactions();
  const last = recent.data?.pages[0]?.items.find((t) => t.type === "debit");

  // Home-screen quick actions: the three in app.json (Info.plist) plus a
  // dynamic "repeat the last one" (iOS shows at most four).
  useEffect(() => {
    const items: RouterAction[] = [];
    // Android has no static list (app.json's are iOS-only): the same ones
    // here, plus Scan receipt (the launcher shows four).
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

/** Form sheets for the add / edit forms. iOS: full-height card. Android: a
 * Material bottom sheet as tall as the form (one-handed: everything sits
 * near the thumb), drag handle drawn by `SheetHeader`. */
const sheet: NativeStackNavigationOptions = ANDROID
  ? {
      presentation: "formSheet",
      sheetAllowedDetents: "fitToContents",
      sheetElevation: 24,
      // react-native-screens' animated resize (4.30) never grows a sheet
      // back after it shrank: Share → Text → Both left the picture and
      // the Share button below the screen. Resizing without the animation
      // follows the content both ways. Every sheet whose content changes
      // height (share format, bill split, toggles) relies on this.
      sheetResizeAnimationEnabled: false,
    }
  : {
      presentation: "formSheet",
      // Full height: these forms type, and a shorter sheet is pushed up by
      // the keyboard until its header slides under the status bar.
      sheetAllowedDetents: [1],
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

/** A screen opened with the zoom from a row. On iPhone the bar has no
 * title: the zoom doesn't slide the bar, so its title and the large title of
 * the screen below cross-faded on top of each other on the way back. The
 * page draws its own (`PageTitle`, components/page-title.tsx), where the
 * row's title flies to. Android keeps the header title. */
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

/** A public link's page: pushed with a plain title. */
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
  // Headers, tab bar and sheets in the theme's own colours (AMOLED black).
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
  const hadToken = useRef(false);
  useEffect(() => {
    if (token === undefined) return;
    shareSession(token, token === null && hadToken.current);
    if (token === null) {
      void forgetCache();
      clearOutbox();
      // Half-typed forms (and the photos they kept) are that user's. Not on
      // every guest launch (no token there either).
      if (hadToken.current) clearBookScope();
      // Their face too: the next one without an account starts on the owl.
      if (hadToken.current) forgetGuestAvatar();
      if (hadToken.current)
        clearDrafts((v) => {
          for (const u of (v as { photos?: string[] }).photos ?? [])
            forgetReceiptImage(u);
        });
      void QuickActions.setItems([]).catch(() => {});
      // A photo shared while signed in goes with that user; one shared
      // before signing in waits for the sign-in.
      if (hadToken.current) forgetSharedReceipt();
    }
    hadToken.current = !!token;
  }, [token]);
  // Receipts shared from Photos & co. (signed in or not: it asks first).
  useSharedReceipt();

  // The native splash is plain colour; the owl splash takes over from it and
  // plays once the session is known.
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
          {/* Every screen sets its bar style: one screen's "light" (welcome,
              scan) otherwise stays after it on Android. */}
          <Stack
            screenOptions={{
              headerShown: false,
              statusBarStyle: c.dark ? "light" : "dark",
            }}
          >
            {/* Someone's public link (https://spentowl.com/s/… and /p/…,
                universal / app links): opens with or without an account. */}
            <Stack.Screen name="s/[token]" options={link} />
            <Stack.Screen name="p/[token]" options={link} />
            <Stack.Protected guard={inApp}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen
                name="add"
                // A widget/shortcut link with other params opens a fresh form.
                getId={({ params }) => JSON.stringify(params ?? {})}
                options={({ route }) =>
                  ANDROID
                    ? sheet
                    : {
                        ...sheet,
                        // iPhone: a native glass nav bar (✕ · title · scan ·
                        // ✓, buttons from `add.tsx`); the form scrolls under
                        // it and pads its top by the bar's height.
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
              {/* The avatar (and the square crop for its photo) works
                  without an account too: then it's kept on the phone. */}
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
              {/* Guests see what they'd get with an account. */}
              <Stack.Screen
                name="recurring/index"
                options={zoomed("Recurring")}
              />
              <Stack.Screen
                name="reminders/index"
                options={zoomed("Reminders")}
              />
            </Stack.Protected>
            {/* Other people and the server: only with an account. */}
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
          <ActionSheetHost />
          <PromptHost />
          {/* Over everything, signed in or not: a store version is out. */}
          <ForceUpdate />
          <OwlSplash ready />
        </ThemeProvider>
      </PersistQueryClientProvider>
    </GestureHandlerRootView>
  );
}
