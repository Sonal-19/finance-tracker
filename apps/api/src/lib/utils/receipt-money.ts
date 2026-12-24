import { type Row, wordsIn } from "./receipt-rows";
import type { ReceiptItem } from "./receipt-types";

export type Money = {
  value: number;
  raw: string;
  currency: "INR" | "USD" | null;
  start: number;
  end: number;
  row: number;
  words: number[];
};

const NOT_MONEY = [
  /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g,
  /\b\d{4}-\d{2}-\d{2}\b/g,
  /\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?/gi,
  /\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?,?(?:\s+'?\d{2,4})?/gi,
  /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?,?(?:\s+\d{4})?/gi,
  /#\s*[\w-]+/g,
  /\b(?:no|num|number|id|inv|invoice|bill|order|txn|ref|table|token|kot|gstin|fssai|pan|cin|ph|phone|mob|mobile|tel|pin)\.?\s*[:#-]?\s*[\w/-]*\d[\w/-]*/gi,
  /\+?\b\d{10,}\b/g,
  /\b\d+(?:\.\d+)?\s*%/g,
  /\b\d+\s*(?:items?|nos?|pcs?|qty|kg|gm?s?|ml|ltrs?|l|serves?)\b/gi,
  /\b\d+(?:\.\d+)?\s*(?:km[s$]?|kilomet(?:er|re)s?|miles?|mi)(?![\p{L}])/giu,
  /\(serves\s+\d+\)/gi,
  /^\s*(?:[^\p{L}\d\s]+\s*|[OoQ0]\s+)?\d{1,3}\s*[x×*]\s/giu,
  /\b\d{1,3}\s*[x×]\s/gi,
  /\b[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]{3}\b/g,
];

export const MONEY_RE =
  /(₹|rs\.?|inr|\$|usd)?\s*(-?(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d{1,2})?)(\s*\/-)?/gi;

export function maskNonMoney(text: string) {
  let t = text;
  for (const re of NOT_MONEY) t = t.replace(re, (m) => " ".repeat(m.length));
  return t;
}

export function readMoney(rows: Row[]): Money[] {
  const out: Money[] = [];
  rows.forEach((row, r) => {
    const masked = maskNonMoney(row.text);
    for (const m of masked.matchAll(MONEY_RE)) {
      const [, mark, num, suffix] = m;
      const digits = num!.replace(/,/g, "");
      const hasDecimals = digits.includes(".");
      const marked = !!mark || !!suffix;
      const value = Math.round(Number(digits) * 100);
      if (!Number.isFinite(value) || value <= 0 || value > 1e12) continue;
      if (!marked && !hasDecimals && digits.length > 7) continue;
      const start = m.index! + m[0].indexOf(num!);
      if (!mark) {
        const glued = masked.slice(0, start).match(/[^\s=:(/]*$/)![0];
        if (/\p{L}/u.test(glued) && !/^(?:\d*[x×*]|[FRZ₹])$/i.test(glued))
          continue;
      }
      const end = start + num!.length;
      const lower = (mark ?? "").toLowerCase();
      out.push({
        value,
        raw: digits,
        currency: !mark
          ? null
          : lower === "$" || lower === "usd"
            ? "USD"
            : "INR",
        start,
        end,
        row: r,
        words: wordsIn(
          row,
          mark ? m.index! + m[0].indexOf(mark) : start,
          end + (suffix?.length ?? 0),
        ),
      });
    }
  });
  return out;
}

export const atRowEnd = (row: Row, m: Money) =>
  maskNonMoney(row.text)
    .slice(m.end)
    .replace(/[\s>›»)\]|/-]/g, "") === "";

type Kind =
  "total" | "subtotal" | "discount" | "charge" | "round" | "saved" | "paid";

const LABELS: { kind: Kind; re: RegExp; score: number; name: string }[] = [
  {
    kind: "saved",
    re: /\b(?:you(?:'ve)?\s+saved|saved|savings?|you\s+save)\b/i,
    score: 0,
    name: "Saved",
  },
  { kind: "total", re: /\bgrand\s*total\b/i, score: 100, name: "Grand total" },
  {
    kind: "total",
    re: /\b(?:total|net|amount)\s*(?:payable|due|to\s*pay)\b|\bto\s*pay\b|\bpayable\b/i,
    score: 95,
    name: "To pay",
  },
  {
    kind: "total",
    re: /\b(?:amount|total)\s*paid\b|\bpaid\s*amount\b|\byou\s*paid\b|\bpaid\s+(?:via|by|using|with)\b/i,
    score: 92,
    name: "Paid",
  },
  {
    kind: "total",
    re: /\b(?:bill|order|invoice|net|final)\s*(?:total|amount|amt)\b|\btotal\s*(?:amount|amt|bill)\b/i,
    score: 90,
    name: "Total",
  },
  {
    kind: "subtotal",
    re: /\bsub\s*-?\s*total\b|\bitem\s*total\b|\bitems?\s*value\b|\bgross\b|\bbasic\s*amount\b|\btaxable\b/i,
    score: 30,
    name: "Sub total",
  },
  {
    kind: "discount",
    re: /\bdiscount|\bcoupon\b|\bpromo|\boffer\b|\bcashback\b|\bless\b|\bvoucher\b/i,
    score: 0,
    name: "Discount",
  },
  {
    kind: "round",
    re: /\bround(?:ed)?\s*(?:off|ing)?\b/i,
    score: 0,
    name: "Round off",
  },
  {
    kind: "charge",
    re: /\b(?:c|s|i|u)?gst\b|\btax(?:es)?\b|\bvat\b|\bcess\b|\bcharges?\b|\bfees?\b|\bdelivery\b|\bpackag|\bservice\b|\btip\b|\bconvenience\b|\bplatform\b|\bhandling\b|\bsurcharge\b/i,
    score: 0,
    name: "Charges",
  },
  {
    kind: "total",
    re: /\btotal\b(?![\s.:]*(?:dist|km|qty|quantity|items?|weight|wt|units?|pcs|kg|savings?)\b)/i,
    score: 75,
    name: "Total",
  },
  {
    kind: "paid",
    re: /\b(?:cash|card|upi|change|tendered|received|balance|visa|mastercard|master\s*card|rupay|amex|maestro)\b/i,
    score: 0,
    name: "Payment",
  },
];

export function labelOf(text: string) {
  const words = maskNonMoney(text).replace(MONEY_RE, " ");
  for (const l of LABELS) if (l.re.test(words)) return l;
  return null;
}

type Tagged = Money & {
  kind: Kind | null;
  label: string | null;
  score: number;
  alts: number[];
};

const rupeeAsSeven = (m: Money) =>
  !m.currency &&
  /^7\d+(\.\d{1,2})?$/.test(m.raw) &&
  m.raw.replace(/\.\d+$/, "").length >= 2
    ? [Math.round(Number(m.raw.slice(1)) * 100)]
    : [];

export function tagMoney(rows: Row[], money: Money[]): Tagged[] {
  return money.map((m) => {
    const row = rows[m.row]!;
    let label = labelOf(row.text.slice(0, m.start));
    if (
      !label &&
      maskNonMoney(row.text).replace(MONEY_RE, "").trim().length <= 2 &&
      m.row > 0
    ) {
      const above = rows[m.row - 1]!;
      const gap = row.top - above.bottom;
      if (
        gap < Math.max(row.height, above.height) * 1.6 &&
        !money.some((o) => o.row === m.row - 1)
      )
        label = labelOf(above.text);
    }
    return {
      ...m,
      kind: label?.kind ?? null,
      label: label?.name ?? null,
      score: label?.score ?? 0,
      alts: [m.value, ...rupeeAsSeven(m)],
    };
  });
}

export function reconcile(tagged: Tagged[], items: ReceiptItem[]) {
  const totals = tagged.filter((t) => t.kind === "total");
  const parts = tagged.filter(
    (t) =>
      t.kind && ["subtotal", "discount", "charge", "round"].includes(t.kind),
  );
  const fixed = new Map<Tagged, number>();
  if (!totals.length) return fixed;
  const itemSum = items.reduce((s, i) => s + (i.amount ?? 0), 0);
  const choices = [...parts, ...totals].filter((t) => t.alts.length > 1);
  if (choices.length > 10) return fixed;

  const sign = (t: Tagged) => (t.kind === "discount" ? -1 : 1);
  let bestCount = Number.POSITIVE_INFINITY;
  for (let mask = 0; mask < 1 << choices.length; mask++) {
    const pick = (t: Tagged) => {
      const k = choices.indexOf(t);
      return k >= 0 && mask & (1 << k) ? t.alts[1]! : t.value;
    };
    const sub = parts.find((p) => p.kind === "subtotal");
    const base = sub ? pick(sub) : itemSum;
    if (!base) continue;
    const others = parts.filter((p) => p.kind !== "subtotal");
    const off = others
      .filter((p) => p.kind === "discount")
      .reduce((s, p) => s + pick(p), 0);
    if (off > base) continue;
    const rest = others.reduce((s, p) => s + sign(p) * pick(p), 0);
    const subOff =
      sub && itemSum && Math.abs(pick(sub) - itemSum) > 100 ? 2 : 0;
    for (const total of totals) {
      const want = pick(total);
      if (Math.abs(base + rest - want) > 100) continue;
      const count = choices.filter((_, k) => mask & (1 << k)).length + subOff;
      if (count < bestCount) {
        bestCount = count;
        fixed.clear();
        choices.forEach((t, k) => {
          if (mask & (1 << k)) fixed.set(t, t.alts[1]!);
        });
      }
    }
  }
  return fixed;
}
