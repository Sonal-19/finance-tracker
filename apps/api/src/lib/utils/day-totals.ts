export type DayTotal = { date: string; income: number; expense: number };

export function dayTotalsByDate(
  pages: readonly ({ dayTotals?: readonly DayTotal[] } | undefined)[],
) {
  const out: Record<string, { income: number; expense: number }> = {};
  for (const page of pages) {
    const days = page?.dayTotals;
    if (!Array.isArray(days)) {
      Object.assign(out, days ?? {});
      continue;
    }
    for (const d of days)
      out[d.date] = { income: d.income, expense: d.expense };
  }
  return out;
}

export const byDateDesc = (a: DayTotal, b: DayTotal) =>
  a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
