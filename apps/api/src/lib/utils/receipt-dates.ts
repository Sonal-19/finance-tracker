import { DATE_PATTERNS } from "./receipt-items";
import { type Row, wordsIn } from "./receipt-rows";
import type { Found } from "./receipt-types";

const pad = (n: number) => String(n).padStart(2, "0");

function validDate(y: number, m: number, d: number) {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

function fitDate(year: number | null, m: number, d: number, today: string) {
  const ty = Number(today.slice(0, 4));
  const y = year !== null && year < 100 ? year + 2000 : year;
  const s = validDate(y ?? ty, m, d);
  if (!s) return null;
  if (y === null && s > today) return validDate(ty - 1, m, d);
  const max = `${ty}-${today.slice(5)}`;
  if (s > max && s.slice(0, 7) > today.slice(0, 7)) return null;
  if (Number(s.slice(0, 4)) < ty - 3) return null;
  return s;
}

export function findDate(
  rows: Row[],
  today: string,
  monthFirst = false,
): Found<string> | null {
  let best: (Found<string> & { score: number }) | null = null;
  rows.forEach((row, r) => {
    for (const p of DATE_PATTERNS) {
      const m = row.text.match(p.re);
      if (!m) continue;
      const [y, mo, d] = p.get(m);
      const orders: [number, number][] = p.numeric
        ? monthFirst
          ? [
              [d, mo],
              [mo, d],
            ]
          : [
              [mo, d],
              [d, mo],
            ]
        : [[mo, d]];
      let value: string | null = null;
      for (const [mm, dd] of orders) {
        value = fitDate(y, mm, dd, today);
        if (value) break;
      }
      if (!value) continue;
      const score =
        (/\b(?:date|dated|dt|placed|ordered|paid|bill)\b/i.test(row.text)
          ? 10
          : 0) +
        (y !== null ? 2 : 0) -
        r * 0.01 -
        (/\b(?:exp|expiry|valid|due|delivery\s+by|best\s+before)\b/i.test(
          row.text,
        )
          ? 20
          : 0);
      const len = m[0].replace(/[\s,.-]+$/, "").length;
      if (!best || score > best.score)
        best = { value, words: wordsIn(row, m.index!, m.index! + len), score };
      break;
    }
  });
  if (!best) return null;
  const { value, words } = best;
  return { value, words };
}
