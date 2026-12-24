import { formatDay } from "@/lib/format";
import type { PublicBook } from "@/lib/public-links";

type Item = PublicBook["items"][number];

type Category = PublicBook["months"][number]["categories"][number];

export function periodCategories(months: PublicBook["months"]) {
  const byId = new Map<number, Category>();
  for (const m of months)
    for (const c of m.categories) {
      const prev = byId.get(c.categoryId);
      byId.set(
        c.categoryId,
        prev
          ? {
              ...prev,
              amount: prev.amount + c.amount,
              count: prev.count + c.count,
            }
          : { ...c },
      );
    }
  return [...byId.values()].sort((a, b) => b.amount - a.amount);
}

export const ymd = (d: unknown) => String(d).slice(0, 10);

export function groupByDay(items: Item[]) {
  const days: { date: string; items: Item[] }[] = [];
  for (const t of items) {
    const d = ymd(t.date);
    const last = days[days.length - 1];
    if (last?.date === d) last.items.push(t);
    else days.push({ date: d, items: [t] });
  }
  return days;
}

export function periodLabel(from: string | null, to: string | null) {
  if (from && to) return `${formatDay(ymd(from))} – ${formatDay(ymd(to))}`;
  if (from) return `From ${formatDay(ymd(from))}`;
  if (to) return `Until ${formatDay(ymd(to))}`;
  return null;
}
