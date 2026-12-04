/**
 * The Transactions tab's periods, on date-only "yyyy-MM-dd" strings (UTC
 * maths, so no DST drift): the same day / week (Monday–Sunday) / month /
 * year / all the web's Transactions page uses, the period before it to
 * compare with, and labels.
 */

export type Mode = "day" | "week" | "month" | "year" | "all";
export type Range = { from: string; to: string };

const parse = (s: string) => new Date(`${s}T00:00:00Z`);
const fmt = (d: Date) => d.toISOString().slice(0, 10);
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const LONG_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function addDays(s: string, n: number) {
  const d = parse(s);
  d.setUTCDate(d.getUTCDate() + n);
  return fmt(d);
}
export const daysBetween = (a: string, b: string) =>
  Math.round((parse(b).getTime() - parse(a).getTime()) / 86_400_000);
export const dayOfMonth = (s: string) => Number(s.slice(8, 10));
/** 0 = Monday … 6 = Sunday. */
export const weekday = (s: string) => (parse(s).getUTCDay() + 6) % 7;
export const monthShort = (s: string) => MONTHS[Number(s.slice(5, 7)) - 1]!;
export const monthLong = (s: string) => LONG_MONTHS[Number(s.slice(5, 7)) - 1]!;
export const dayShort = (s: string) => DAYS[parse(s).getUTCDay()]!;

/** The day, week, month or year that `date` falls in. */
export function rangeOf(mode: Exclude<Mode, "all">, date: string): Range {
  const d = parse(date);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  switch (mode) {
    case "day":
      return { from: date, to: date };
    case "week": {
      const from = addDays(date, -weekday(date));
      return { from, to: addDays(from, 6) };
    }
    case "month":
      return {
        from: fmt(new Date(Date.UTC(y, m, 1))),
        to: fmt(new Date(Date.UTC(y, m + 1, 0))),
      };
    case "year":
      return { from: `${y}-01-01`, to: `${y}-12-31` };
  }
}

/** The first day of the period `n` periods after the one `date` is in. */
export function step(mode: Exclude<Mode, "all">, date: string, n: number) {
  const from = rangeOf(mode, date).from;
  const d = parse(from);
  switch (mode) {
    case "day":
      return addDays(from, n);
    case "week":
      return addDays(from, n * 7);
    case "month":
      return fmt(
        new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)),
      );
    case "year":
      return `${d.getUTCFullYear() + n}-01-01`;
  }
}

/** How many periods `date` is after the one `today` is in (≤ 0 in the past). */
export function offsetOf(
  mode: Exclude<Mode, "all">,
  date: string,
  today: string,
) {
  const a = rangeOf(mode, today).from;
  const b = rangeOf(mode, date).from;
  switch (mode) {
    case "day":
      return daysBetween(a, b);
    case "week":
      return Math.round(daysBetween(a, b) / 7);
    case "month":
      return (
        (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 +
        Number(b.slice(5, 7)) -
        Number(a.slice(5, 7))
      );
    case "year":
      return Number(b.slice(0, 4)) - Number(a.slice(0, 4));
  }
}

export function dayLabel(date: string, today: string) {
  if (date === today) return "Today";
  if (date === addDays(today, -1)) return "Yesterday";
  const year =
    date.slice(0, 4) === today.slice(0, 4) ? "" : ` ${date.slice(0, 4)}`;
  return `${dayShort(date)}, ${dayOfMonth(date)} ${monthShort(date)}${year}`;
}

/** "November 2026", "24 – 30 Nov", "Today", "2026". */
export function spanLabel(mode: Exclude<Mode, "all">, r: Range, today: string) {
  switch (mode) {
    case "day":
      return dayLabel(r.from, today);
    case "week": {
      const sameMonth = r.from.slice(0, 7) === r.to.slice(0, 7);
      const start = sameMonth
        ? String(dayOfMonth(r.from))
        : `${dayOfMonth(r.from)} ${monthShort(r.from)}`;
      const year =
        r.to.slice(0, 4) === today.slice(0, 4) ? "" : ` ${r.to.slice(2, 4)}`;
      return `${start} – ${dayOfMonth(r.to)} ${monthShort(r.to)}${year}`;
    }
    case "month":
      return `${monthLong(r.from)} ${r.from.slice(0, 4)}`;
    case "year":
      return r.from.slice(0, 4);
  }
}

/** "This month", "Last week"… for the period `n` steps from today's. */
export function relativeLabel(mode: Exclude<Mode, "all">, n: number) {
  const unit = { day: "", week: "week", month: "month", year: "year" }[mode];
  if (mode === "day") return n === 0 ? "Today" : n === -1 ? "Yesterday" : null;
  if (n === 0) return `This ${unit}`;
  if (n === -1) return `Last ${unit}`;
  return null;
}

/**
 * What a period is compared with: the whole period before or, while the
 * period is still running, the same number of days at the start of that one.
 */
export function previousSpan(
  mode: Exclude<Mode, "all">,
  r: Range,
  today: string,
): Range & { label: string } {
  const from = step(mode, r.from, -1);
  const whole = rangeOf(mode, from).to;
  const running = r.from <= today && today < r.to;
  const same = addDays(from, daysBetween(r.from, today));
  const to = running && same < whole ? same : whole;
  const label = {
    day: () =>
      from === addDays(today, -1) ? "yesterday" : dayLabel(from, today),
    week: () => (running ? "the same days last week" : "the week before"),
    month: () =>
      !running
        ? monthLong(from)
        : dayOfMonth(to) === 1
          ? `1 ${monthShort(from)}`
          : `1–${dayOfMonth(to)} ${monthShort(from)}`,
    year: () =>
      running
        ? `1 Jan – ${dayOfMonth(to)} ${monthShort(to)} ${to.slice(0, 4)}`
        : from.slice(0, 4),
  }[mode]();
  return { from, to, label };
}

/** The bars a period is drawn with: a day each, or a month each for a year. */
export function barKeys(r: Range, unit: "day" | "month") {
  const out: string[] = [];
  if (unit === "month") {
    for (let d = r.from.slice(0, 7); d <= r.to.slice(0, 7); ) {
      out.push(d);
      const [y, m] = d.split("-").map(Number) as [number, number];
      d = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
    }
    return out;
  }
  for (let d = r.from; d <= r.to; d = addDays(d, 1)) out.push(d);
  return out;
}
