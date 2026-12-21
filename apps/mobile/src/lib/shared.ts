import { ExtensionStorage } from "@bacons/apple-targets";
import { type Href, router } from "expo-router";
import { useEffect, useMemo, useRef } from "react";
import { AppState, Platform } from "react-native";

import {
  type ActivityState,
  FtLiveActivity,
  FtSession,
} from "../../modules/ft-native";
import { API_URL } from "./config";
import { queueIntentTxn, type TxnBody, useOutbox } from "./outbox";
import { refetchMoney } from "./outbox/send";
import { usePrefs } from "./prefs";
import {
  useAccounts,
  useBudget,
  useCategories,
  useMe,
  useMonthSummary,
  useTodaySummary,
  useTotalBalance,
  useTransactions,
} from "./queries";
import { useRecurring } from "./recurring";
import {
  comingUp,
  useComingUpDays,
  useReminders,
  useUpcomingReminders,
} from "./reminders";
import { useIsGuest } from "./session";
import { type Palette, paletteFor, useThemeStore } from "./theme";

/**
 * Everything the app hands to the widget extension (targets/widget):
 * the session (Keychain, for Siri/Shortcuts to log entries) and a snapshot
 * of the numbers the widgets and Live Activity draw. Must match `Snapshot`
 * in targets/widget/_shared/Shared.swift.
 */
export const APP_GROUP = "group.lol.u4.ft";
const ios = Platform.OS === "ios";
const storage = ios ? new ExtensionStorage(APP_GROUP) : null;

/**
 * Called on sign-in, app start and sign-out (null). `signedOut` drops the
 * previous user's snapshot; a guest start (also no token) must keep it, or
 * the widgets and Siri never see the guest's categories.
 */
export function shareSession(token: string | null, signedOut = false) {
  try {
    FtSession?.setSession(token, API_URL, APP_GROUP);
    if (signedOut) {
      storage?.remove("snapshot");
      storage?.remove(INTENT_INBOX);
      void FtLiveActivity?.endActivity();
      ExtensionStorage.reloadWidget();
    }
  } catch (e) {
    console.warn("[shared] session", e);
  }
}

type Snapshot = {
  name: string | null;
  month: string;
  spent: number;
  income: number;
  balance: number | null;
  budget: number | null;
  today: number;
  todayDate: string;
  count: number;
  recent: {
    id: number;
    title: string;
    category: string;
    amount: number;
    type: string;
    date: string;
    color: string | null;
  }[];
  categories: {
    id: number;
    name: string;
    type: string;
    color: string | null;
  }[];
  /** Active payment methods, the default first (Siri's "Paid with"). */
  accounts: { id: number; name: string }[];
  /** Home's "Coming up", most urgent first: what the widget's changing
   * line can lead with. Bills carry their due `day`, reminders their `at`;
   * the widget words them for the moment it draws. */
  upcoming: {
    title: string;
    kind: "bill" | "income" | "reminder";
    day: string | null;
    at: string | null;
    amount: number | null;
    href: string;
  }[];
  /** The app's theme resolved for each iOS appearance (`useWidgetTheme`). */
  theme: { light: WidgetColors; dark: WidgetColors };
  updatedAt: string;
};

/** The colours the widget draws with, as hex. Must match `WidgetColors`
 * in Shared.swift. */
type WidgetColors = {
  background: string;
  card: string;
  foreground: string;
  muted: string;
  primary: string;
  onPrimary: string;
  income: string;
  expense: string;
  warning: string;
};

const widgetColors = (p: Palette): WidgetColors => ({
  background: p.background,
  card: p.card,
  foreground: p.foreground,
  muted: p.muted,
  primary: p.primary,
  onPrimary: p.onPrimary,
  income: p.income,
  expense: p.expense,
  warning: p.warning,
});

/**
 * The widget follows iOS's appearance, so it gets both: what the app would
 * show in light and in dark. A fixed choice in Appearance (Light, Dark,
 * AMOLED) is used for both, like the app itself.
 */
function useWidgetTheme() {
  const mode = useThemeStore((s) => s.mode);
  const systemDark = useThemeStore((s) => s.systemDark);
  const admin = useThemeStore((s) => s.admin);
  const user = useThemeStore((s) => s.user);
  return useMemo(() => {
    const light = mode === "system" ? "light" : mode;
    const dark = mode === "system" ? systemDark : mode;
    return {
      light: widgetColors(paletteFor(light, admin, user)),
      dark: widgetColors(paletteFor(dark, admin, user)),
    };
  }, [mode, systemDark, admin, user]);
}

/** yyyy-MM-dd in Asia/Kolkata. */
export const todayIST = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
    new Date(),
  );

const monthName = () =>
  new Intl.DateTimeFormat("en-IN", {
    month: "long",
    timeZone: "Asia/Kolkata",
  }).format(new Date());

/**
 * Mounted once while signed in: whenever the numbers change, writes the
 * snapshot, reloads the widgets and updates (or starts/ends) the Live
 * Activity.
 */
export function useWidgetSync() {
  const me = useMe();
  const month = useMonthSummary();
  const day = useTodaySummary();
  const balance = useTotalBalance();
  const budget = useBudget();
  const cats = useCategories();
  const accounts = useAccounts();
  const guest = useIsGuest();
  const reminders = useReminders();
  const rules = useRecurring(!guest);
  const slots = useUpcomingReminders();
  const { days } = useComingUpDays();
  const recent = useTransactions();
  const liveActivity = usePrefs((s) => s.liveActivity);
  const theme = useWidgetTheme();
  const last = useRef("");

  const items = useMemo(
    () => recent.data?.pages[0]?.items ?? [],
    [recent.data],
  );
  const ready = !!month.data && !!cats.data;

  useEffect(() => {
    if (!ios || !ready) return;
    const today = todayIST();
    const debitsToday = items.filter(
      (t) => t.date === today && t.type === "debit",
    );
    const snapshot: Snapshot = {
      name: me.data?.name.split(" ")[0] ?? null,
      month: monthName(),
      spent: month.data?.current.expense ?? 0,
      income: month.data?.current.income ?? 0,
      balance: balance.data?.balance ?? null,
      budget: budget.data?.overall.budget ?? null,
      today: day.data?.current.expense ?? 0,
      todayDate: today,
      count: debitsToday.length,
      recent: items.slice(0, 8).map((t) => ({
        id: t.id,
        title: t.note || t.category.name,
        category: t.category.name,
        amount: t.amount,
        type: t.type,
        date: t.date,
        color: t.category.color ?? null,
      })),
      // Most used first, so Quick Add shows the ones you actually use.
      categories: [...(cats.data ?? [])]
        .sort((a, b) => b.txnCount - a.txnCount)
        .map((c) => ({ id: c.id, name: c.name, type: c.type, color: c.color })),
      accounts: (accounts.data?.accounts ?? [])
        .filter((a) => a.status === "active")
        .sort((a, b) => Number(!!b.defaultSince) - Number(!!a.defaultSince))
        .map((a) => ({ id: a.id, name: a.name })),
      // Wider than Home's window (a week) so the widget can say "next" too;
      // it still only leads with what's close. Hidden on Home (0), hidden here.
      upcoming:
        guest || days <= 0
          ? []
          : comingUp(reminders.data, rules.data, slots.data, Math.max(days, 7))
              .slice(0, 5)
              .map((it) => ({
                title: it.title,
                kind: it.key.startsWith("r")
                  ? "reminder"
                  : it.type === "credit"
                    ? "income"
                    : "bill",
                day: it.day ?? null,
                at: it.key.startsWith("r") ? it.at.toISOString() : null,
                amount: it.amount ?? null,
                href: it.href,
              })),
      theme,
      updatedAt: new Date().toISOString(),
    };
    const { updatedAt: _u, ...compare } = snapshot;
    const key = JSON.stringify([compare, liveActivity]);
    if (key === last.current) return;
    last.current = key;

    try {
      storage?.set("snapshot", JSON.stringify(snapshot));
      ExtensionStorage.reloadWidget();
    } catch (e) {
      console.warn("[shared] snapshot", e);
    }

    const lastTxn = debitsToday[0] ?? items[0];
    const state: ActivityState = {
      spentToday: snapshot.today,
      spentMonth: snapshot.spent,
      budget: snapshot.budget,
      count: debitsToday.length,
      lastTitle: lastTxn ? lastTxn.note || lastTxn.category.name : null,
      lastAmount: lastTxn?.amount ?? null,
      lastType: lastTxn?.type ?? null,
    };
    void syncActivity(liveActivity, state);
  }, [
    ready,
    items,
    me.data,
    month.data,
    day.data,
    balance.data,
    budget.data,
    cats.data,
    accounts.data?.accounts,
    guest,
    reminders.data,
    rules.data,
    slots.data,
    days,
    liveActivity,
    theme,
  ]);

  // Coming back to the app refreshes what the widgets show.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") {
        void month.refetch();
        void day.refetch();
      }
    });
    return () => sub.remove();
  }, [month, day]);
}

async function syncActivity(on: boolean, state: ActivityState) {
  if (!FtLiveActivity) return;
  try {
    if (!on) {
      if (FtLiveActivity.activeActivityId()) await FtLiveActivity.endActivity();
      return;
    }
    if (FtLiveActivity.activeActivityId())
      await FtLiveActivity.updateActivity(state);
    else if (FtLiveActivity.areActivitiesEnabled())
      await FtLiveActivity.startActivity("Today's spending", state);
  } catch (e) {
    console.warn("[shared] live activity", e);
  }
}

export const liveActivitiesAvailable = () =>
  !!FtLiveActivity && FtLiveActivity.areActivitiesEnabled();

const INTENT_INBOX = "intentTxns";
type InboxTxn = TxnBody & { clientId: string; currency?: string };

/**
 * Siri / Shortcuts "Log Transaction" writes each entry to the App Group
 * (`IntentInbox` in targets/widget/_shared/Api.swift) before sending it. On
 * launch and whenever the app comes to the front they're moved into the
 * outbox under the intent's `clientId`, so they show at once and are sent
 * from here when the intent was offline (the API dedupes one it already
 * saved). A non-INR entry (a USD receipt) only refreshes the lists: the
 * outbox overlay would show its dollars as rupees.
 */
export function useIntentInbox() {
  useEffect(() => {
    if (!storage) return;
    let wait: ReturnType<typeof setTimeout> | undefined;
    const take = () => {
      // Queued before the outbox is read back from disk, it'd be lost.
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
      // Leave anything the intent added while we read.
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
    // A cold start for the intent can mount us before it has written.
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

/**
 * Opens the screen an App Intent left in the App Group (`pendingOpen`, e.g.
 * the Control Center "Add Expense" / "Scan Receipt" buttons), on launch and whenever the app
 * comes to the front. Only app paths are taken.
 */
export function usePendingOpen() {
  useEffect(() => {
    if (!storage) return;
    const take = () => {
      const path = storage.get("pendingOpen");
      if (!path) return;
      storage.remove("pendingOpen");
      if (/^\/(add|scan)(\?|$)/.test(path))
        // After the navigator has mounted on a cold start.
        setTimeout(() => router.push(path as Href), 50);
    };
    // A cold start for the intent can mount us before its perform() has
    // written the key, so look again for the first few seconds too.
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
