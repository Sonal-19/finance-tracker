import {
  ANDROID_PACKAGE,
  APP_STORE_URL,
  IOS_APP_STORE_ID,
  PLAY_STORE_URL,
} from "$/lib/utils/app-stores";
import * as Application from "expo-application";
import { useCallback, useEffect, useState } from "react";
import { AppState, Linking } from "react-native";

import { FtAppUpdate } from "../../modules/ft-native";
import { useOutbox } from "./outbox";
import { ANDROID } from "./platform";

/** The App Store storefront to look the app up in (the lookup defaults to
 * the US store, which can lag the Indian one). */
const IOS_STOREFRONT = "in";

const newer = (a: string, b: string) =>
  a.localeCompare(b, undefined, { numeric: true }) > 0;

/** True when the App Store lists a higher version than this install. A
 * TestFlight build ahead of the store is never blocked. */
async function iosStoreIsNewer(): Promise<boolean> {
  const installed = Application.nativeApplicationVersion;
  if (!installed) return false;
  const res = await fetch(
    `https://itunes.apple.com/lookup?id=${IOS_APP_STORE_ID}&country=${IOS_STOREFRONT}&t=${Date.now()}`,
  );
  if (!res.ok) return false;
  const body = (await res.json()) as { results?: { version?: string }[] };
  const store = body.results?.[0]?.version;
  return !!store && newer(store, installed);
}

async function openStore() {
  if (ANDROID) {
    await Linking.openURL(`market://details?id=${ANDROID_PACKAGE}`).catch(() =>
      Linking.openURL(PLAY_STORE_URL),
    );
  } else {
    await Linking.openURL(
      `itms-apps://apps.apple.com/app/id${IOS_APP_STORE_ID}`,
    ).catch(() => Linking.openURL(APP_STORE_URL));
  }
}

/**
 * Forces the installed app onto the latest store version, like MyAstaLife.
 *
 * Android: Google Play's immediate in-app update (full screen; the app
 * restarts when it is done). If the person backs out, or Play won't run it,
 * `required` stays true and `ForceUpdate` blocks the app until they update.
 * iOS: compares with the App Store listing and blocks the same way.
 *
 * Checks on start, whenever the app comes back to the front (returning from
 * the store after updating clears the block) and when the phone comes back
 * online. Never blocks without an answer: offline, debug and sideloaded
 * builds (Play can't answer for those) and dev builds just carry on.
 */
export function useAppUpdate() {
  const [required, setRequired] = useState(false);
  const online = useOutbox((s) => s.online);

  /** `prompt` opens Play's update screen; other checks only refresh. */
  const check = useCallback(async (prompt: boolean) => {
    if (__DEV__) return;
    try {
      if (ANDROID) {
        const info = await FtAppUpdate?.appUpdateInfo?.();
        if (!info) return;
        setRequired(info.available);
        if (info.available && prompt && info.immediateAllowed) {
          const result = await FtAppUpdate?.startAppUpdate?.();
          if (result === "ok") setRequired(false);
        }
      } else {
        setRequired(await iosStoreIsNewer());
      }
    } catch {
      // Offline or the store didn't answer: try again on the next check.
    }
  }, []);

  // On start, and again (with Play's screen) each time the phone is back
  // online, so an update released while offline is taken at once.
  useEffect(() => {
    // Asks the store (an external system); state is set once it answers.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (online) void check(true);
  }, [online, check]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void check(false);
    });
    return () => sub.remove();
  }, [check]);

  /** Play's own update screen when it allows one, else the store page. */
  const update = useCallback(async () => {
    if (ANDROID) {
      const result = await FtAppUpdate?.startAppUpdate?.().catch(
        () => "failed" as const,
      );
      if (result === "ok") return setRequired(false);
      if (result === "cancelled") return;
    }
    await openStore().catch(() => {});
  }, []);

  return { required, update };
}
