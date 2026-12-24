import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  differenceInCalendarDays,
  endOfMonth,
  endOfWeek,
  endOfYear,
  format,
  parseISO,
  startOfMonth,
  startOfWeek,
  startOfYear,
} from "date-fns";

import { dayLabel } from "@/lib/format";

export const MODES = ["day", "week", "month", "year"] as const;
export type Mode = (typeof MODES)[number];

export type Range = { from: string; to: string };

export const MAX_CHART_DAYS = 62;

export const ymdOf = (d: Date) => format(d, "yyyy-MM-dd");

const same = (d: Date) => d;

export const MODE: Record<
  Mode,
  {
    label: string;
    short: string;
    current: string;
    start: (d: Date) => Date;
    end: (d: Date) => Date;
    step: (d: Date, n: number) => Date;
  }
> = {
  day: {
    label: "Daily",
    short: "Day",
    current: "Today",
    start: same,
    end: same,
    step: addDays,
  },
  week: {
    label: "Weekly",
    short: "Week",
    current: "This week",
    start: (d) => startOfWeek(d, { weekStartsOn: 1 }),
    end: (d) => endOfWeek(d, { weekStartsOn: 1 }),
    step: addWeeks,
  },
  month: {
    label: "Monthly",
    short: "Month",
    current: "This month",
    start: startOfMonth,
    end: endOfMonth,
    step: addMonths,
  },
  year: {
    label: "Yearly",
    short: "Year",
    current: "This year",
    start: startOfYear,
    end: endOfYear,
    step: addYears,
  },
};

export function periodRange(mode: Mode, date: string): Range {
  const d = parseISO(date);
  return { from: ymdOf(MODE[mode].start(d)), to: ymdOf(MODE[mode].end(d)) };
}

export function spanLabel(mode: Mode, r: Range, today: string) {
  const from = parseISO(r.from);
  switch (mode) {
    case "day":
      return dayLabel(r.from);
    case "week": {
      const to = parseISO(r.to);
      const end = r.to.slice(0, 4) === today.slice(0, 4) ? "d MMM" : "d MMM yy";
      return `${format(from, r.from.slice(0, 7) === r.to.slice(0, 7) ? "d" : "d MMM")} – ${format(to, end)}`;
    }
    case "month":
      return format(from, "MMMM yyyy");
    case "year":
      return format(from, "yyyy");
  }
}

export function previousSpan(mode: Mode, r: Range, today: string) {
  const start = MODE[mode].step(parseISO(r.from), -1);
  const whole = MODE[mode].end(start);
  const running = r.from <= today && today < r.to;
  const sameDays = addDays(
    start,
    differenceInCalendarDays(parseISO(today), parseISO(r.from)),
  );
  const end = running && sameDays < whole ? sameDays : whole;
  const from = ymdOf(start);
  const label = {
    day: () => {
      const l = dayLabel(from);
      return l === "Yesterday" || l === "Today" ? l.toLowerCase() : l;
    },
    week: () => (running ? "the same days last week" : "the week before"),
    month: () =>
      !running
        ? format(start, "MMMM")
        : end.getDate() === 1
          ? `1 ${format(start, "MMM")}`
          : `1–${end.getDate()} ${format(start, "MMM")}`,
    year: () =>
      running ? `1 Jan – ${format(end, "d MMM yyyy")}` : format(start, "yyyy"),
  }[mode]();
  return { from, to: ymdOf(end), label };
}
