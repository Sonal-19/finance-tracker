import { atRowEnd, labelOf, type Money } from "./receipt-money";
import { type Row, tidyCase, wordsIn } from "./receipt-rows";
import type { Found, OcrWord, ReceiptItem } from "./receipt-types";

const MONTHS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];

export const DATE_PATTERNS: {
  re: RegExp;
  get: (m: RegExpMatchArray) => [number | null, number, number];
  numeric?: true;
}[] = [
  {
    re: /\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/,
    get: (m) => [+m[1]!, +m[2]!, +m[3]!],
  },
  {
    re: /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/,
    get: (m) => [+m[3]!, +m[2]!, +m[1]!],
    numeric: true,
  },
  {
    re: /\b(\d{1,2})(?:st|nd|rd|th)?[\s-]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?(?:[\s-]*'?(\d{4}|\d{2})\b(?!:))?/i,
    get: (m) => [
      m[3] ? +m[3] : null,
      MONTHS.indexOf(m[2]!.toLowerCase().slice(0, 3)) + 1,
      +m[1]!,
    ],
  },
  {
    re: /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?(?:\s+(\d{4}))?\b/i,
    get: (m) => [
      m[3] ? +m[3] : null,
      MONTHS.indexOf(m[1]!.toLowerCase().slice(0, 3)) + 1,
      +m[2]!,
    ],
  },
];

const NOT_MERCHANT =
  /^(?:tax\s*invoice|invoice|retail\s*invoice|receipt|bill(?:\s*of\s*supply)?|cash\s*memo|estimate|order\b|welcome|thank|gstin|fssai|date|time|ph\b|phone|tel|mob|you(?:'ve)?\s*saved|saved|view\s*menu|delivered|order\s*placed|payment|paid|qty|item|s\.?\s*no|total|table|token|kot|customer|cashier|copy|duplicate|original|rate\b|reorder|help|support|download|share|details|summary|bill\s*details)/i;

export function findMerchant(
  rows: Row[],
  words: OcrWord[],
): Found<string> | null {
  let best: { row: number; score: number; text: string } | null = null;
  rows.forEach((row, r) => {
    if (row.top > 0.4) return;
    const text = row.text
      .replace(/(?:\.{2,}|…)\s*$/, "")
      .replace(/^[^\p{L}\d]+|[^\p{L}\d)]+$/gu, "")
      .trim();
    const letters = text.replace(/[^\p{L}]/gu, "").length;
    if (letters < 3 || letters / Math.max(text.length, 1) < 0.55) return;
    if (NOT_MERCHANT.test(text)) return;
    if (labelOf(text) && /\d/.test(text)) return;
    if (/^\d+\s*[x×*]\s/.test(text)) return;
    if (DATE_PATTERNS.some((p) => p.re.test(text))) return;
    if (
      /\b(?:road|rd|street|st|nagar|sector|phase|lane|marg|chowk|near|opp|floor|plot|shop\s*no|\d{6})\b/i.test(
        text,
      ) &&
      r > 0
    )
      return;
    const score = row.height * 10 - row.top * 0.5 - r * 0.02;
    if (!best || score > best.score) best = { row: r, score, text };
  });
  if (!best) return null;
  const { row, text } = best as { row: number; text: string };
  return {
    value: tidyCase(text).slice(0, 80),
    words: rows[row]!.words.filter((i) => words[i]!.text.trim()),
  };
}

const ITEM_QTY =
  /^\s*(?:[^\p{L}\d\s]+\s*|[OoQ0]\s+)?(\d{1,3})\s*[x×*]\s+(.+)$/iu;

export function findItems(
  rows: Row[],
  money: Money[],
  merchantRow: number | null,
) {
  const items: (ReceiptItem & { words: number[] })[] = [];
  rows.forEach((row, r) => {
    if (r === merchantRow) return;
    const rowMoney = money.filter((m) => m.row === r);
    const priceText = rowMoney.length
      ? row.text.slice(0, rowMoney[0]!.start)
      : row.text;
    const name0 = priceText.replace(/[₹$]|rs\.?\s*$/gi, "").trim();
    const qtyMatch = name0.match(ITEM_QTY);
    if (!qtyMatch && !rowMoney.length) return;
    const name = (qtyMatch ? qtyMatch[2]! : name0)
      .replace(/^[^\p{L}\d]+|[\s:|-]+$/gu, "")
      .trim();
    const letters = name.replace(/[^\p{L}]/gu, "").length;
    if (letters < 3 || labelOf(name) || NOT_MERCHANT.test(name)) return;
    if (!qtyMatch && !atRowEnd(row, rowMoney[rowMoney.length - 1]!)) return;
    const price = rowMoney.length ? rowMoney[rowMoney.length - 1]! : null;
    items.push({
      name: tidyCase(name).slice(0, 80),
      qty: qtyMatch ? Number(qtyMatch[1]) : null,
      amount: price?.value ?? null,
      words: wordsIn(
        row,
        priceText.indexOf(name),
        priceText.indexOf(name) + name.length,
      ),
    });
  });
  return items.slice(0, 30);
}
