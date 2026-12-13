/** One day's income and expense in a transaction list page (paise). */
export type DayTotal = { date: string; income: number; expense: number };

/** Every page's `dayTotals` as one lookup by `yyyy-MM-dd`. */
export function dayTotalsByDate(
  pages: readonly ({ dayTotals?: readonly DayTotal[] } | undefined)[],
) {
  const out: Record<string, { income: number; expense: number }> = {};
  for (const page of pages) {
    const days = page?.dayTotals;
    // A page cached before 1.1 holds the old `{ [date]: totals }` object.
    if (!Array.isArray(days)) {
      Object.assign(out, days ?? {});
      continue;
    }
    for (const d of days)
      out[d.date] = { income: d.income, expense: d.expense };
  }
  return out;
}

/** Newest day first, like the API. */
export const byDateDesc = (a: DayTotal, b: DayTotal) =>
  a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
