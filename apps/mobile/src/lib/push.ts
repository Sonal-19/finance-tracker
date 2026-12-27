import { PUSH_CHANNELS } from "$/lib/utils/push-channels";
import * as Application from "expo-application";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { type Href, router } from "expo-router";
import { useEffect } from "react";
import { Platform } from "react-native";

import { alertAgent, isAgentAlert } from "./agent-alert";
import { api, call } from "./api";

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
  "/agents",
]);

Notifications.setNotificationHandler({
  handleNotification: async (n) => ({
    shouldShowBanner: !isAgentAlert(n.request.content),
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

async function apnsEnvironment() {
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

export async function enablePush() {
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
  // Android reports a never-asked permission as "denied" + canAskAgain (iOS says "undetermined").
  let { status, canAskAgain } = await Notifications.getPermissionsAsync();
  if (status !== "granted" && canAskAgain)
    ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== "granted") return false;
  await register(await Notifications.getDevicePushTokenAsync());
  return true;
}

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

export function usePush(signedIn: boolean) {
  useEffect(() => {
    if (!signedIn) return;
    enablePush().catch((e) => console.warn("[push] register failed", e));
    const rotated = Notifications.addPushTokenListener((t) => {
      register(t).catch((e) => console.warn("[push] re-register failed", e));
    });
    const tapped = Notifications.addNotificationResponseReceivedListener(open);
    const arrived = Notifications.addNotificationReceivedListener((n) =>
      alertAgent(n.request.content),
    );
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
      arrived.remove();
      clearTimeout(timer);
    };
  }, [signedIn]);
}
