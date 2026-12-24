import { monthForecast } from "$/lib/utils/month-forecast";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";

import { useBookScope } from "@/lib/book-scope";
import { todayYmd } from "@/lib/local";
import {
  offsetOf,
  previousSpan,
  rangeOf,
  spanLabel,
  step,
} from "@/lib/periods";
import { useBudget, useTxnList } from "@/lib/queries";
import { useBiggest, useMonthSummary } from "@/lib/reports";
import { useColors } from "@/lib/theme";

export function useMonth() {
  const c = useColors();
  const today = todayYmd();
  const params = useLocalSearchParams<{ month?: string }>();
  const asked = /^\d{4}-\d{2}$/.test(params.month ?? "")
    ? offsetOf("month", `${params.month}-01`, today)
    : 0;
  const [offset, setOffset] = useState(Math.min(0, asked));
  const [selected, setSelected] = useState<number | null>(null);
  const { bookId } = useBookScope();

  const running = offset === 0;
  const range = rangeOf("month", step("month", today, offset));
  const prev = previousSpan("month", range, today);
  const summary = useMonthSummary(bookId, running ? undefined : range.from);
  const before = useMonthSummary(bookId, prev.from);
  const budget = useBudget(bookId).data?.overall.budget ?? null;
  const biggest = useBiggest(range.from.slice(0, 7), bookId);

  const s = summary.data;
  const buckets = s?.buckets ?? [];
  const past = buckets.filter((b) => b.key <= today);
  const line = past.map((b) => b.cumulativeExpense ?? 0);
  const lastLine = (before.data?.buckets ?? []).map(
    (b) => b.cumulativeExpense ?? 0,
  );
  const spent = s?.current.expense ?? 0;
  const forecast = running
    ? monthForecast(
        past.map((b) => b.expense),
        buckets.length,
      )
    : null;
  const byNow =
    before.data?.buckets
      .filter((b) => b.key <= prev.to)
      .reduce((a, b) => a + b.expense, 0) ?? null;

  const categories = (s?.expenseByCategory ?? []).filter((x) => x.total > 0);
  const category = categories.find((x) => x.id === selected);
  const entries = useTxnList({
    from: range.from,
    to: range.to,
    type: "debit",
    ...(bookId ? { bookId } : {}),
    ...(category ? { categoryIds: String(category.id) } : {}),
  });
  const list = category
    ? (entries.data?.pages ?? [])
        .flatMap((p) => p?.items ?? [])
        .filter((t) => bookId || t.book.totals === "included")
    : biggest;

  const go = (next: number) => {
    setSelected(null);
    setOffset(Math.min(0, next));
  };

  return {
    c,
    today,
    offset,
    go,
    running,
    range,
    prev,
    title: spanLabel("month", range, today),
    summary,
    s,
    spent,
    line,
    lastLine,
    daysInMonth: buckets.length,
    forecast,
    byNow,
    budget,
    categories,
    category,
    toggle: (id: number) => setSelected((was) => (was === id ? null : id)),
    list,
    refresh: () => Promise.all([summary.refetch(), before.refetch()]),
  };
}

export type MonthState = ReturnType<typeof useMonth>;
