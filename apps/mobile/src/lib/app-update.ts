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

const IOS_STOREFRONT = "in";

const newer = (a: string, b: string) =>
  a.localeCompare(b, undefined, { numeric: true }) > 0;

// A TestFlight build ahead of the store is never blocked.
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

export function useAppUpdate() {
  const [required, setRequired] = useState(false);
  const online = useOutbox((s) => s.online);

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

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (online) void check(true);
  }, [online, check]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void check(false);
    });
    return () => sub.remove();
  }, [check]);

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
