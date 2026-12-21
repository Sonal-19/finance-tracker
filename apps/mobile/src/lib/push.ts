import { PUSH_CHANNELS } from "$/lib/utils/push-channels";
import * as Application from "expo-application";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { type Href, router } from "expo-router";
import { useEffect } from "react";
import { Platform } from "react-native";

import { api, call } from "./api";

/**
 * Pushes for the native app: the raw APNs token on iOS (the API sends to
 * Apple itself), the FCM token on Android. The token is tied to the login
 * session on the server, so it is sent again after every sign-in and app
 * start (tokens also rotate). Signing out ends the session, which drops it.
 *
 * Every push carries `url`, the same path the web would open; the app opens
 * it if it has that screen, else Home.
 */

/** Paths the app has a screen for so far (`src/app`). */
const APP_ROUTES = new Set([
  "/",
  "/transactions",
  "/settings",
  "/add",
  "/split",
  "/chats",
  "/chat",
  "/accounts",
  "/budgets",
  "/books",
  "/recurring",
  "/notifications",
]);

// Show banners while the app is open too (the default hides them).
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

async function apnsEnvironment() {
  // Xcode / dev builds get sandbox tokens; TestFlight and the App Store
  // production ones. Sending to the wrong server fails with BadDeviceToken.
  const env =
    await Application.getIosPushNotificationServiceEnvironmentAsync().catch(
      () => null,
    );
  return env === "development" ? ("sandbox" as const) : ("production" as const);
}

async function register(token: Notifications.DevicePushToken) {
  if (typeof token.data !== "string") return;
  if (token.type === "ios")
    await call(
      api.push.native.post({
        provider: "apns",
        token: token.data,
        environment: await apnsEnvironment(),
      }),
    );
  else if (token.type === "android")
    await call(api.push.native.post({ provider: "fcm", token: token.data }));
}

/**
 * Asks for permission (the system dialog shows only the first time) and
 * registers this device. Called once signed in.
 */
export async function enablePush() {
  // One channel per kind of push (the API picks it), so each can be turned
  // off in Android's app settings. Re-creating one only updates its name and
  // description; the user's choices for it stay.
  if (Platform.OS === "android")
    await Promise.all(
      PUSH_CHANNELS.map((ch) =>
        Notifications.setNotificationChannelAsync(ch.id, {
          name: ch.name,
          description: ch.description,
          importance: AndroidImportance.HIGH,
        }),
      ),
    );
  // Ask while the OS still lets us. Android reports a never-asked
  // permission as "denied" + canAskAgain (iOS says "undetermined").
  let { status, canAskAgain } = await Notifications.getPermissionsAsync();
  if (status !== "granted" && canAskAgain)
    ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== "granted") return false;
  await register(await Notifications.getDevicePushTokenAsync());
  return true;
}

/** The app screen for a web path from a notification, or null. */
export function appPathFor(url: string): string | null {
  const path = url.split(/[?#]/)[0] ?? "/";
  if (path === "/chat") return "/chats";
  if (path === "/reminders") return "/notifications";
  const known =
    APP_ROUTES.has(path) ||
    /^\/(transaction|person|group|books)\/\d+$/.test(path) ||
    /^\/chat\/[ug]\d+$/.test(path);
  return known ? url : null;
}

function open(response: Notifications.NotificationResponse | null) {
  const url = response?.notification.request.content.data?.url;
  if (typeof url !== "string") return;
  router.push((appPathFor(url) ?? "/") as Href);
}

/**
 * While signed in: registers the device, re-registers when the token
 * rotates, and opens the tapped notification's screen (also the one that
 * launched the app).
 */
export function usePush(signedIn: boolean) {
  useEffect(() => {
    if (!signedIn) return;
    enablePush().catch((e) => console.warn("[push] register failed", e));
    const rotated = Notifications.addPushTokenListener((t) => {
      register(t).catch((e) => console.warn("[push] re-register failed", e));
    });
    const tapped = Notifications.addNotificationResponseReceivedListener(open);
    // Cold start from a tap: wait a tick so the navigator is mounted.
    const cold = Notifications.getLastNotificationResponse();
    const timer = cold
      ? setTimeout(() => {
          open(cold);
          Notifications.clearLastNotificationResponse();
        }, 0)
      : undefined;
    return () => {
      rotated.remove();
      tapped.remove();
      clearTimeout(timer);
    };
  }, [signedIn]);
}
