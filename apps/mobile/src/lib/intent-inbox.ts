import { ExtensionStorage } from "@bacons/apple-targets";
import { type Href, router } from "expo-router";
import { useEffect } from "react";
import { AppState, Platform } from "react-native";

import { queueIntentTxn, type TxnBody, useOutbox } from "./outbox";
import { refetchMoney } from "./outbox/send";

// Must match `Snapshot` in targets/widget/_shared/Shared.swift.
export const APP_GROUP = "group.lol.u4.ft";

export const ios = Platform.OS === "ios";

export const storage = ios ? new ExtensionStorage(APP_GROUP) : null;

export const INTENT_INBOX = "intentTxns";

type InboxTxn = TxnBody & { clientId: string; currency?: string };

export function useIntentInbox() {
  useEffect(() => {
    if (!storage) return;
    let wait: ReturnType<typeof setTimeout> | undefined;
    const take = () => {
      if (!useOutbox.getState().hydrated) {
        clearTimeout(wait);
        wait = setTimeout(take, 150);
        return;
      }
      const raw = storage.get(INTENT_INBOX);
      if (!raw) return;
      let list: InboxTxn[] = [];
      try {
        list = JSON.parse(raw) as InboxTxn[];
      } catch {
        storage.remove(INTENT_INBOX);
        return;
      }
      if (!list.length) return;
      let refresh = false;
      for (const { clientId, currency, ...body } of list) {
        if (currency && currency !== "INR") refresh = true;
        else queueIntentTxn(body, clientId);
      }
      const taken = new Set(list.map((t) => t.clientId));
      const now = storage.get(INTENT_INBOX);
      const rest = now
        ? (JSON.parse(now) as InboxTxn[]).filter((t) => !taken.has(t.clientId))
        : [];
      if (rest.length) storage.set(INTENT_INBOX, JSON.stringify(rest));
      else storage.remove(INTENT_INBOX);
      if (refresh) void refetchMoney();
    };
    take();
    const timers = [400, 1200, 2500].map((ms) => setTimeout(take, ms));
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") take();
    });
    return () => {
      sub.remove();
      clearTimeout(wait);
      for (const t of timers) clearTimeout(t);
    };
  }, []);
}

export function usePendingOpen() {
  useEffect(() => {
    if (!storage) return;
    const take = () => {
      const path = storage.get("pendingOpen");
      if (!path) return;
      storage.remove("pendingOpen");
      if (/^\/(add|scan)(\?|$)/.test(path))
        setTimeout(() => router.push(path as Href), 50);
    };
    take();
    const timers = [400, 1200, 2500, 5000].map((ms) => setTimeout(take, ms));
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") take();
    });
    return () => {
      sub.remove();
      for (const t of timers) clearTimeout(t);
    };
  }, []);
}
