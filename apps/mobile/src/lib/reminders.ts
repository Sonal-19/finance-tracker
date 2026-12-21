import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert } from "react-native";

import { api, call } from "./api";
import { haptic } from "./haptics";
import { isGuest } from "./session";
import { CONFIG_KEY } from "./theme-sync";

/**
 * Reminders (`/api/reminders`, rules shared with the web in
 * `$/lib/utils/reminders`): the user's own (a date + time that can repeat)
 * and the ones recurring entries send before they're due. The server's
 * scheduler sends them as notifications either way; these hooks only show
 * and edit them.
 */

const fetchMine = () => call(api.reminders.get());
export type Reminder = Awaited<ReturnType<typeof fetchMine>>[number];
const fetchUpcoming = () => call(api.reminders.upcoming.get());
export type Upcoming = Awaited<ReturnType<typeof fetchUpcoming>>[number];

export type Repeat = "once" | "daily" | "weekly" | "monthly" | "yearly";
export const REPEATS: { value: Repeat; label: string }[] = [
  { value: "once", label: "Never" },
  { value: "daily", label: "Every day" },
  { value: "weekly", label: "Every week" },
  { value: "monthly", label: "Every month" },
  { value: "yearly", label: "Every year" },
];

export const useReminders = () =>
  useQuery({
    queryKey: ["reminders"],
    queryFn: fetchMine,
    enabled: !isGuest(),
  });

/** Recurring entries' reminders still to go off. */
export const useUpcomingReminders = () =>
  useQuery({
    queryKey: ["reminders", "upcoming"],
    queryFn: fetchUpcoming,
    enabled: !isGuest(),
    staleTime: 5 * 60_000,
  });

/** "in 25 min", "in 3 h", "tomorrow 09:00", "Mon 18:30", "12 Dec". */
export function whenLabel(at: Date, now = new Date()) {
  const ms = at.getTime() - now.getTime();
  const time = at.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  if (ms < 0) return "now";
  if (ms < 60 * 60_000) return `in ${Math.max(1, Math.round(ms / 60_000))} min`;
  const day = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(at) - day(now)) / 86_400_000);
  if (days === 0)
    return ms < 6 * 3600_000
      ? `in ${Math.round(ms / 3600_000)} h`
      : `today ${time}`;
  if (days === 1) return `tomorrow ${time}`;
  if (days < 7)
    return `${at.toLocaleDateString("en-IN", { weekday: "short" })} ${time}`;
  return at.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

const failed = (title: string) => (e: Error) => {
  haptic("error");
  Alert.alert(title, e.message);
};

/** How many days ahead Home's "Coming up" card looks (0 = no card). */
export function useComingUpDays() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: CONFIG_KEY,
    queryFn: () => call(api.profile.config.get()),
    enabled: !isGuest(),
  });
  const days = q.data?.DASHBOARD.COMING_UP_DAYS ?? 3;
  const set = useMutation({
    mutationFn: (n: number) =>
      call(api.profile.config.patch({ DASHBOARD: { COMING_UP_DAYS: n } })),
    onMutate: (n) => {
      haptic("select");
      const before = q.data;
      if (before)
        qc.setQueryData(CONFIG_KEY, {
          ...before,
          DASHBOARD: { ...before.DASHBOARD, COMING_UP_DAYS: n },
        });
      return { before };
    },
    onSuccess: (saved) => qc.setQueryData(CONFIG_KEY, saved),
    onError: failed("Couldn't save"),
  });
  return { days, set: (n: number) => set.mutate(n) };
}

export const COMING_UP_CHOICES = [0, 1, 2, 3, 5, 7, 14];
export const comingUpLabel = (n: number) =>
  n === 0 ? "Off" : n === 1 ? "1 day before" : `${n} days before`;

export type ReminderInput = {
  title: string;
  note?: string | null;
  date: string;
  time: string;
  repeat: Repeat;
};

function useRefresh() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["reminders"] });
}

export function useSaveReminder() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: ReminderInput & { id?: number; status?: "active" | "paused" }) =>
      id
        ? call(api.reminders({ id }).patch(body))
        : call(api.reminders.post(body)),
    onSuccess: () => {
      haptic("success");
      void refresh();
    },
    onError: failed("Couldn't save"),
  });
}

export function useReminderStatus() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: "active" | "paused" }) =>
      call(api.reminders({ id }).patch({ status })),
    onSuccess: () => {
      haptic("success");
      void refresh();
    },
    onError: failed("Couldn't change it"),
  });
}

export function useDeleteReminder() {
  const refresh = useRefresh();
  const m = useMutation({
    mutationFn: (id: number) => call(api.reminders({ id }).delete()),
    onSuccess: () => {
      haptic("success");
      void refresh();
    },
    onError: failed("Couldn't delete"),
  });
  return (id: number, after?: () => void) => {
    haptic("warning");
    Alert.alert("Delete this reminder?", undefined, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => m.mutate(id, { onSuccess: () => after?.() }),
      },
    ]);
  };
}

/** Something on the Home "Coming up" card. */
export type ComingItem = {
  key: string;
  /** When it matters: the reminder's time, or the day an entry is due. */
  at: Date;
  title: string;
  /** "Due today", "Reminder in 20 min", "Expected tomorrow"… */
  when: string;
  /** yyyy-MM-dd an entry is due (recurring only; `at` may be a reminder
   * slot or today). */
  day?: string;
  detail: string | null;
  amount?: number;
  type?: "debit" | "credit";
  href: string;
  /** Higher = more urgent; the card is ordered and coloured by it. */
  score: number;
  level: "now" | "soon" | "later";
};

type RuleLike = {
  id: number;
  status: string;
  type: "debit" | "credit";
  amount: number;
  note: string | null;
  nextRunDate: string;
  endDate: string | null;
  category: { name: string };
};

const dayStart = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate());
const daysUntil = (ymd: string, now: Date) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return Math.round(
    (new Date(y ?? 2000, (m ?? 1) - 1, d ?? 1).getTime() -
      dayStart(now).getTime()) /
      86_400_000,
  );
};

/**
 * Everything worth a glance, most urgent first: your own reminders and
 * recurring entries from `days` before they're due (with
 * their next reminder when one is set). Urgency rises as the time gets
 * close; due today beats a reminder tonight, which beats due tomorrow; a
 * bigger amount nudges an entry up among equals.
 */
export function comingUp(
  mine: Reminder[] | undefined,
  rules: RuleLike[] | undefined,
  upcoming: Upcoming[] | undefined,
  /** Show things from this many days before (the user's setting). */
  days = 3,
  now = new Date(),
): ComingItem[] {
  if (days <= 0) return [];
  const out: ComingItem[] = [];
  for (const r of mine ?? []) {
    if (r.status !== "active" || !r.nextAt) continue;
    const at = new Date(String(r.nextAt));
    const hours = (at.getTime() - now.getTime()) / 3600_000;
    if (hours < -0.25 || hours > days * 24) continue;
    const score =
      hours <= 1 ? 95 - hours * 10 : hours <= 6 ? 80 - hours : 50 - hours / 2;
    out.push({
      key: `r${r.id}`,
      at,
      title: r.title,
      when: hours <= 0 ? "Now" : `Reminder ${whenLabel(at, now)}`,
      detail: r.note,
      href: `/reminders/edit?id=${r.id}`,
      score,
      level: hours <= 1 ? "now" : hours <= 12 ? "soon" : "later",
    });
  }
  for (const rule of rules ?? []) {
    if (rule.status !== "active") continue;
    if (rule.endDate && rule.nextRunDate > rule.endDate) continue;
    const left = daysUntil(rule.nextRunDate, now);
    if (left < 0 || left > days) continue;
    const slot = upcoming
      ?.find((u) => u.recurringId === rule.id)
      ?.slots.map((x) => new Date(String(x.at)))
      .find((d) => d.getTime() > now.getTime());
    const credit = rule.type === "credit";
    const verb = credit ? "Expected" : "Due";
    const when =
      left === 0
        ? `${verb} today`
        : left === 1
          ? `${verb} tomorrow`
          : `${verb} in ${left} days`;
    // Money going out matters a little more than money coming in.
    const weight = Math.min(8, Math.log10(Math.max(1, rule.amount / 100)) * 2);
    const score =
      (left === 0 ? 90 : left === 1 ? 70 : left === 2 ? 45 : 30) +
      weight +
      (credit ? -5 : 0);
    out.push({
      key: `u${rule.id}`,
      at: slot ?? dayStart(now),
      title: rule.note?.trim() || rule.category.name,
      when,
      detail: slot && left > 0 ? `Reminder ${whenLabel(slot, now)}` : null,
      day: rule.nextRunDate,
      amount: rule.amount,
      type: rule.type,
      href: `/recurring/edit?id=${rule.id}`,
      score,
      level: left === 0 ? "now" : left === 1 ? "soon" : "later",
    });
  }
  return out.sort(
    (a, b) => b.score - a.score || a.at.getTime() - b.at.getTime(),
  );
}
