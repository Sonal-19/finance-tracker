export type ReminderCadence = "daily" | "once";
export type ReminderRepeat = "once" | "daily" | "weekly" | "monthly" | "yearly";

export const DEFAULT_RECURRING_REMINDER = {
  daysBefore: 3,
  time: "09:00",
  cadence: "daily" as ReminderCadence,
};
export const MAX_DAYS_BEFORE = 30;
export const TIME_PATTERN = "^([01]\\d|2[0-3]):[0-5]\\d$";

type RuleReminder = {
  reminder: "default" | "custom" | "off";
  reminderDaysBefore: number | null;
  reminderTime: string | null;
  reminderCadence: ReminderCadence | null;
};

export function ruleReminder(rule: RuleReminder) {
  if (rule.reminder === "off") return null;
  if (rule.reminder === "default") return DEFAULT_RECURRING_REMINDER;
  return {
    daysBefore:
      rule.reminderDaysBefore ?? DEFAULT_RECURRING_REMINDER.daysBefore,
    time: rule.reminderTime ?? DEFAULT_RECURRING_REMINDER.time,
    cadence: rule.reminderCadence ?? DEFAULT_RECURRING_REMINDER.cadence,
  };
}

const parse = (s: string) => new Date(`${s}T00:00:00Z`);
const fmt = (d: Date) => d.toISOString().slice(0, 10);

export function addDaysTo(s: string, n: number) {
  const d = parse(s);
  d.setUTCDate(d.getUTCDate() + n);
  return fmt(d);
}

export function addMonthsTo(s: string, n: number, anchorDay: number) {
  const d = parse(s);
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  const last = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(anchorDay, last));
  return fmt(target);
}

export function zonedInstant(date: string, time: string, tz: string) {
  const [h, m] = time.split(":").map(Number);
  const guess = new Date(`${date}T${time}:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(guess);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asLocal = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
  );
  const offset = asLocal - guess.getTime();
  return new Date(
    Date.UTC(
      Number(date.slice(0, 4)),
      Number(date.slice(5, 7)) - 1,
      Number(date.slice(8, 10)),
      h,
      m,
    ) - offset,
  );
}

export type ReminderSlot = {
  date: string;
  at: Date;
  daysLeft: number;
};

export function recurringSlots(
  rule: RuleReminder,
  runDate: string,
  tz: string,
): ReminderSlot[] {
  const r = ruleReminder(rule);
  if (!r) return [];
  const days =
    r.cadence === "once" || r.daysBefore === 0
      ? [r.daysBefore]
      : Array.from({ length: r.daysBefore }, (_, i) => r.daysBefore - i);
  return days.map((d) => {
    const date = addDaysTo(runDate, -d);
    return { date, at: zonedInstant(date, r.time, tz), daysLeft: d };
  });
}

export function dueSlot(slots: ReminderSlot[], now: Date) {
  const day = 24 * 60 * 60 * 1000;
  return (
    slots
      .filter((s) => s.at <= now && now.getTime() - s.at.getTime() < day)
      .at(-1) ?? null
  );
}

export function nextReminderDate(
  date: string,
  repeat: Exclude<ReminderRepeat, "once">,
  anchorDay: number,
) {
  switch (repeat) {
    case "daily":
      return addDaysTo(date, 1);
    case "weekly":
      return addDaysTo(date, 7);
    case "monthly":
      return addMonthsTo(date, 1, anchorDay);
    case "yearly":
      return addMonthsTo(date, 12, anchorDay);
  }
}

export const daysLeftText = (n: number) =>
  n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`;
