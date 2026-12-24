import { dayTotalsByDate } from "$/lib/utils/day-totals";
import { useEffect, useMemo, useState } from "react";

import type { Bar } from "@/components/txns/period-chart";
import { useBookScope } from "@/lib/book-scope";
import { formatAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { todayYmd } from "@/lib/local";
import {
  barKeys,
  dayLabel,
  dayOfMonth,
  daysBetween,
  dayShort,
  type Mode,
  monthShort,
  offsetOf,
  previousSpan,
  type Range,
  rangeOf,
  relativeLabel,
  spanLabel,
  step,
} from "@/lib/periods";
import {
  type Txn,
  type TxnFilters,
  useTxnList,
  useTxnSummary,
} from "@/lib/queries";

export const MODES: { value: Mode; label: string }[] = [
  { value: "day", label: "D" },
  { value: "week", label: "W" },
  { value: "month", label: "M" },
  { value: "year", label: "Y" },
  { value: "all", label: "All" },
];

export const MONTH_LETTERS = "JFMAMJJASOND";

/** "₹1,23,456" when whole rupees, else "₹1,23,456.50". */
export const big = (paise: number) => formatAmount(paise).replace(/\.00$/, "");

/**
 * The Transactions tab's state: the period (mode + offset), filters and
 * search, the summary and list queries for it, the bar chart's data and
 * what to call the period. The header and the list both read this.
 */
export function useTxnPeriod() {
  const today = todayYmd();
  const [mode, setMode] = useState<Mode>("month");
  const [offset, setOffset] = useState(0);
  const [type, setType] = useState<"debit" | "credit" | undefined>();
  const [cats, setCats] = useState<number[]>([]);
  const [searching, setSearching] = useState(false);
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [scrub, setScrub] = useState<number | null>(null);
  // Home's book switcher, shown in this header too.
  const { bookId } = useBookScope();

  useEffect(() => {
    const id = setTimeout(() => setQ(typed.trim()), 300);
    return () => clearTimeout(id);
  }, [typed]);

  const date = mode === "all" ? today : step(mode, today, offset);
  const range: Range | null = mode === "all" ? null : rangeOf(mode, date);
  const prev =
    mode === "all" || !range ? null : previousSpan(mode, range, today);
  const filters: TxnFilters = useMemo(
    () => ({
      ...(range ? { from: range.from, to: range.to } : {}),
      ...(type ? { type } : {}),
      ...(bookId ? { bookId } : {}),
      ...(cats.length ? { categoryIds: cats.join(",") } : {}),
      ...(q ? { q } : {}),
    }),
    [range?.from, range?.to, type, bookId, cats, q], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const summary = useTxnSummary(
    filters,
    prev ? { from: prev.from, to: prev.to } : undefined,
  );
  const list = useTxnList(filters);

  const s = summary.data;
  const kind: "income" | "expense" = type === "credit" ? "income" : "expense";
  const main = s?.totals[kind] ?? 0;
  const before = s?.previous?.[kind] ?? 0;

  // ── bars ────────────────────────────────────────────────────────────────
  const chart = useMemo(() => {
    if (!s) return null;
    let span: Range | null = range;
    let unit: "day" | "month" = mode === "year" ? "month" : "day";
    if (mode === "all") {
      const first = s.days.reduce((m, d) => (d.date < m ? d.date : m), today);
      const from = rangeOf("month", step("month", today, -23)).from;
      span = { from: first > from ? first : from, to: today };
      unit = "month";
    }
    if (!span || mode === "day") return null;
    const byKey = new Map<string, number>();
    for (const d of s.days) {
      const key = unit === "month" ? d.date.slice(0, 7) : d.date;
      byKey.set(key, (byKey.get(key) ?? 0) + d[kind]);
    }
    const keys = barKeys(span, unit);
    const bars: Bar[] = keys.map((key, i) => {
      let label: string | null = null;
      if (unit === "month") {
        const m = Number(key.slice(5, 7));
        label =
          mode === "all"
            ? m === 1 || i === 0
              ? `${MONTH_LETTERS[m - 1]}'${key.slice(2, 4)}`
              : keys.length <= 12
                ? MONTH_LETTERS[m - 1]!
                : null
            : MONTH_LETTERS[m - 1]!;
      } else if (mode === "week") label = dayShort(key).slice(0, 1);
      else {
        const d = dayOfMonth(key);
        label = d === 1 || d % 7 === 1 ? String(d) : null;
      }
      return { key, value: byKey.get(key) ?? 0, label };
    });
    // The average over days (or months) so far, not ones still to come.
    const past = keys.filter(
      (k) => k <= (unit === "month" ? today.slice(0, 7) : today),
    );
    const avg = past.length
      ? past.reduce((a, k) => a + (byKey.get(k) ?? 0), 0) / past.length
      : null;
    return { bars, unit, avg };
  }, [s, range?.from, range?.to, mode, kind, today]); // eslint-disable-line react-hooks/exhaustive-deps

  const scrubbed = scrub !== null ? chart?.bars[scrub] : undefined;
  // A new period drops the scrubbed bar.
  const periodKey = `${mode}|${offset}`;
  const [periodWas, setPeriodWas] = useState(periodKey);
  if (periodWas !== periodKey) {
    setPeriodWas(periodKey);
    setScrub(null);
  }

  // ── what to call this period ───────────────────────────────────────────
  const title =
    mode === "all"
      ? "All time"
      : (relativeLabel(mode, offset) ?? spanLabel(mode, range!, today));
  const subtitle =
    mode === "all" || !range
      ? `${s?.totals.count ?? 0} entries`
      : mode === "day"
        ? dayLabel(range.from, today) === title
          ? `${dayOfMonth(range.from)} ${monthShort(range.from)} ${range.from.slice(0, 4)}`
          : ""
        : spanLabel(mode, range, today) === title
          ? ""
          : spanLabel(mode, range, today);

  const pickBar = (key: string) => {
    if (key.length === 7) {
      setMode("month");
      setOffset(offsetOf("month", `${key}-01`, today));
    } else {
      setMode("day");
      setOffset(offsetOf("day", key, today));
    }
  };
  const changeMode = (m: Mode) => {
    haptic("select");
    // Keep the moment in view: switching week → month stays in that month.
    if (m !== "all")
      setOffset(offsetOf(m, mode === "all" ? today : date, today));
    else setOffset(0);
    setMode(m);
  };

  // ── list, by day ───────────────────────────────────────────────────────
  const pages = useMemo(() => list.data?.pages ?? [], [list.data]);
  const dayTotals = useMemo(() => dayTotalsByDate(pages), [pages]);
  const sections = useMemo(() => {
    const out: { date: string; data: Txn[] }[] = [];
    for (const t of pages.flatMap((p) => p?.items ?? [])) {
      const last = out.at(-1);
      if (last?.date === t.date) last.data.push(t);
      else out.push({ date: t.date, data: [t] });
    }
    return out;
  }, [pages]);

  const spentDays = range
    ? Math.max(
        1,
        daysBetween(range.from, range.to < today ? range.to : today) + 1,
      )
    : Math.max(1, s?.days.length ?? 1);
  // ── what stands out ────────────────────────────────────────────────────
  const highlights = useMemo(() => {
    const active = (s?.days ?? []).filter(
      (d) => d[kind] > 0 && d.date <= today,
    );
    const biggest = active.reduce<(typeof active)[number] | null>(
      (m, d) => (!m || d[kind] > m[kind] ? d : m),
      null,
    );
    const sum = active.reduce((a, d) => a + d[kind], 0);
    return {
      biggest: biggest ? { date: biggest.date, value: biggest[kind] } : null,
      perDay: sum / spentDays,
      /** The average with the biggest day left out (rent day skews it). */
      usual:
        biggest && active.length > 1
          ? (sum - biggest[kind]) / Math.max(1, spentDays - 1)
          : null,
      /** Days so far with nothing spent; unknown over all time. */
      quietDays: range ? Math.max(0, spentDays - active.length) : null,
    };
  }, [s, kind, today, spentDays, range?.from, range?.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const categories = (s?.categories ?? []).filter(
    (x) => x.type === (kind === "income" ? "credit" : "debit"),
  );
  const filtered = !!(type || cats.length || q);

  const clearFilters = () => {
    setType(undefined);
    setCats([]);
    setTyped("");
  };

  return {
    today,
    mode,
    setMode,
    offset,
    setOffset,
    type,
    setType,
    cats,
    setCats,
    searching,
    setSearching,
    typed,
    setTyped,
    q,
    scrub,
    setScrub,
    date,
    range,
    prev,
    summary,
    list,
    s,
    kind,
    main,
    before,
    chart,
    scrubbed,
    title,
    subtitle,
    pickBar,
    changeMode,
    dayTotals,
    sections,
    spentDays,
    highlights,
    categories,
    filtered,
    clearFilters,
  };
}

export type TxnPeriod = ReturnType<typeof useTxnPeriod>;
