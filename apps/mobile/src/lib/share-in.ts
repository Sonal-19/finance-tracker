import { ExtensionStorage } from "@bacons/apple-targets";
import { Directory, File, Paths } from "expo-file-system";
import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";
import { FtNative, type ReceiptImage } from "../../modules/ft-native";
import { useSession } from "./session";
import { APP_GROUP } from "./shared";

/**
 * A photo shared to "SpentOwl" from the share sheet (targets/share): the
 * extension copies it into the App Group's `SharedReceipts/`, leaves its
 * file name under `sharedReceipt` and opens the app. Signed in, it opens
 * the scan screen on it (`/scan?shared=<name>`); otherwise sign-in (or
 * sign-up for a guest) comes first and the photo waits until then.
 */
const KEY = "sharedReceipt";
const FOLDER = "SharedReceipts";
const ANDROID = Platform.OS === "android";

/**
 * Android: MainActivity takes "Share → SpentOwl" (ACTION_SEND image/*) and
 * `modules/ft-native` copies the photo into Documents/SharedReceipts; its
 * name is held here (in memory) until it's opened, like the App Group key.
 */
let androidPending: string | null = null;
const androidStorage = {
  get: () => {
    const fresh = FtNative?.takeSharedImage?.();
    if (fresh) androidPending = fresh;
    return androidPending;
  },
  remove: (_key: string) => {
    androidPending = null;
  },
};

const storage =
  Platform.OS === "ios"
    ? new ExtensionStorage(APP_GROUP)
    : ANDROID
      ? androidStorage
      : null;

export const SHARE_REASON =
  "Sign in to add the receipt you shared. SpentOwl reads it with AI and keeps the photo with the entry.";

function folder(): Directory | null {
  if (ANDROID) return new Directory(Paths.document, FOLDER);
  const group = Paths.appleSharedContainers?.[APP_GROUP];
  return group ? new Directory(group, FOLDER) : null;
}

function sharedFile(name: string): File | null {
  const dir = folder();
  // A bare file name only: the key is written by our extension, but it is
  // still read from shared storage.
  if (!dir || !/^[\w-]+\.\w+$/.test(name)) return null;
  const file = new File(dir, name);
  return file.exists ? file : null;
}

/** Drops the shared photo and its key (after it's read, or on sign-out). */
export function forgetSharedReceipt() {
  storage?.remove(KEY);
  try {
    const dir = folder();
    if (dir?.exists) dir.delete();
  } catch {}
}

/** The shared photo, redrawn under Documents/receipts like a picked one
 * (the scan screen calls this with `?shared=`); the shared copy is dropped. */
export async function takeSharedReceipt(
  name: string,
): Promise<ReceiptImage | null> {
  const file = sharedFile(name);
  if (!file || !FtNative) {
    forgetSharedReceipt();
    return null;
  }
  try {
    return await FtNative.prepareImage(file.uri);
  } finally {
    forgetSharedReceipt();
  }
}

/** Mounted once at the root, signed in or not. */
export function useSharedReceipt() {
  const token = useSession((s) => s.token);
  const guest = useSession((s) => s.guest);
  /** The photo we already asked to sign in for (asked once per photo). */
  const asked = useRef<string | null>(null);

  useEffect(() => {
    if (!storage || token === undefined) return;
    const take = () => {
      const name = storage.get(KEY);
      if (!name) return;
      if (!sharedFile(name)) return forgetSharedReceipt();
      if (token) {
        storage.remove(KEY);
        asked.current = null;
        router.push({ pathname: "/scan", params: { shared: name } });
        return;
      }
      if (asked.current === name) return;
      asked.current = name;
      router.push({
        pathname: "/login",
        params: { mode: guest ? "signup" : "signin", reason: SHARE_REASON },
      });
    };
    // Give a cold start (or a sign-in closing its sheets) time to settle;
    // a share from a running app arrives as it comes to the front.
    const timers = [300, 1200, 2500].map((ms) => setTimeout(take, ms));
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") setTimeout(take, 150);
    });
    return () => {
      sub.remove();
      for (const t of timers) clearTimeout(t);
    };
  }, [token, guest]);
}
