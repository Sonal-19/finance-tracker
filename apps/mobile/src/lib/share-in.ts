import { guessAccount, guessCategoryByWords } from "$/lib/utils/receipt-guess";
import { readSharedText } from "$/lib/utils/shared-text";
import { ExtensionStorage } from "@bacons/apple-targets";
import { Directory, File, Paths } from "expo-file-system";
import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { Alert, AppState, Platform } from "react-native";

import {
  FtReceipts,
  FtShare,
  type ReceiptImage,
} from "../../modules/ft-native";
import { MAX_ATTACHMENT_BYTES } from "./attachments";
import { queryClient } from "./cache";
import { fromAmount } from "./format";
import { haptic } from "./haptics";
import { APP_GROUP } from "./intent-inbox";
import type { useAccounts, useCategories } from "./queries";
import { useSession } from "./session";
import { toYmd } from "./ymd";

const KEY = "sharedReceipt";
const FOLDER = "SharedReceipts";
const ANDROID = Platform.OS === "android";

let androidPending: string | null = null;
const androidStorage = {
  get: () => {
    const fresh = FtShare?.takeSharedImage?.();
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
  "Sign in to add the receipt you shared. SpentOwl reads photos with AI and keeps the file with the entry.";

function folder(): Directory | null {
  if (ANDROID) return new Directory(Paths.document, FOLDER);
  const group = Paths.appleSharedContainers?.[APP_GROUP];
  return group ? new Directory(group, FOLDER) : null;
}

function sharedFile(name: string): File | null {
  const dir = folder();
  if (!dir || !/^[\w-]+\.\w+$/.test(name)) return null;
  const file = new File(dir, name);
  return file.exists ? file : null;
}

export function forgetSharedReceipt() {
  storage?.remove(KEY);
  try {
    const dir = folder();
    if (dir?.exists) dir.delete();
  } catch {}
}

export async function takeSharedReceipt(
  name: string,
): Promise<ReceiptImage | null> {
  const file = sharedFile(name);
  if (!file || !FtReceipts) {
    forgetSharedReceipt();
    return null;
  }
  try {
    return await FtReceipts.prepareImage(file.uri);
  } finally {
    forgetSharedReceipt();
  }
}

export const isSharedPdf = (name: string) =>
  name.toLowerCase().endsWith(".pdf");

async function attachSharedPdf(name: string) {
  const file = sharedFile(name);
  if (!file) return forgetSharedReceipt();
  if ((file.size ?? 0) > MAX_ATTACHMENT_BYTES) {
    forgetSharedReceipt();
    Alert.alert(
      "PDF too large",
      `That PDF is over ${MAX_ATTACHMENT_BYTES / 1024 / 1024} MB, the most an entry can attach.`,
    );
    return;
  }
  try {
    const dir = new Directory(Paths.document, "receipts");
    if (!dir.exists) dir.create({ intermediates: true });
    const kept = new File(dir, name);
    await file.copy(kept);
    if (!kept.exists) throw new Error("not copied");
    forgetSharedReceipt();
    haptic("success");
    router.push({ pathname: "/add", params: { receipt: kept.uri } });
  } catch {
    forgetSharedReceipt();
    Alert.alert("Couldn't open that PDF", "Share it again.");
  }
}

const isSharedText = (name: string) => name.toLowerCase().endsWith(".txt");

async function addFromText(name: string) {
  const text = await sharedFile(name)
    ?.text()
    .catch(() => "");
  forgetSharedReceipt();
  if (!text?.trim()) return;
  const p = readSharedText(text, toYmd(new Date()));
  const categories = p.amount
    ? queryClient.getQueryData<ReturnType<typeof useCategories>["data"]>([
        "categories",
      ])
    : null;
  const accounts = p.amount
    ? queryClient.getQueryData<ReturnType<typeof useAccounts>["data"]>([
        "accounts",
      ])
    : null;
  const category = guessCategoryByWords(p.type, text, categories ?? []);
  const account = guessAccount(text, accounts?.accounts ?? []);
  haptic("success");
  router.push({
    pathname: "/add",
    params: {
      type: p.type,
      note: p.note,
      ...(p.amount ? { amount: fromAmount(p.amount) } : {}),
      ...(p.date ? { date: p.date } : {}),
      ...(category ? { categoryId: String(category.id) } : {}),
      ...(account ? { accountId: String(account.id) } : {}),
    },
  });
}

export function useSharedReceipt() {
  const token = useSession((s) => s.token);
  const guest = useSession((s) => s.guest);
  const asked = useRef<string | null>(null);

  useEffect(() => {
    if (!storage || token === undefined) return;
    const take = () => {
      const name = storage.get(KEY);
      if (!name) return;
      if (!sharedFile(name)) return forgetSharedReceipt();
      if (guest && isSharedText(name)) {
        storage.remove(KEY);
        return void addFromText(name);
      }
      if (token) {
        storage.remove(KEY);
        asked.current = null;
        if (isSharedPdf(name)) return void attachSharedPdf(name);
        if (isSharedText(name)) return void addFromText(name);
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
