import { findDate } from "./receipt-dates";
import { findItems, findMerchant } from "./receipt-items";
import {
  atRowEnd,
  maskNonMoney,
  MONEY_RE,
  readMoney,
  reconcile,
  tagMoney,
} from "./receipt-money";
import { buildRows, deskew, normalizeWord } from "./receipt-rows";
import type { AmountCandidate, OcrPage, ReceiptFields } from "./receipt-types";

export function readReceipt(page: OcrPage, today: string): ReceiptFields {
  const words = deskew(
    page.words.map((w) => ({ ...w, text: normalizeWord(w.text) })),
    page.height / Math.max(page.width, 1),
  );
  const rows = buildRows(words);
  const money = readMoney(rows);
  const merchant = findMerchant(rows, words);
  const merchantRow = merchant
    ? rows.findIndex((r) => r.words.includes(merchant.words[0]!))
    : null;
  const items = findItems(rows, money, merchantRow);
  const tagged = tagMoney(rows, money);

  const corrections: { from: number; to: number }[] = [];
  for (const [t, v] of reconcile(tagged, items)) {
    corrections.push({ from: t.value, to: v });
    t.value = v;
  }
  for (const t of tagged)
    if (
      t.alts.length > 1 &&
      t.value === t.alts[0] &&
      tagged.some((o) => o !== t && o.value === t.alts[1])
    ) {
      corrections.push({ from: t.value, to: t.alts[1]! });
      t.value = t.alts[1]!;
    }

  const heights = rows.map((r) => r.height).sort((a, b) => a - b);
  const typical = heights[Math.floor(heights.length / 2)] ?? 0;
  const doubt = new Set<number>();
  const anyMark =
    money.some((m) => m.currency) ||
    /₹|\brs\.?(?=\s|\d|$)|\binr\b/im.test(rows.map((r) => r.text).join("\n"));
  for (const t of tagged) {
    if (anyMark || t.kind || t.value !== Math.round(Number(t.raw) * 100))
      continue;
    if (!/^[27]\d+(\.\d{1,2})?$/.test(t.raw)) continue;
    if (t.raw.replace(/\.\d+$/, "").length < 2) continue;
    const row = rows[t.row]!;
    const alone =
      maskNonMoney(row.text).replace(MONEY_RE, "").trim().length <= 2;
    const headline = typical > 0 && row.height / typical >= 1.45;
    if (!alone || !headline) continue;
    const rest = Math.round(Number(t.raw.slice(1)) * 100);
    corrections.push({ from: t.value, to: rest });
    doubt.add(t.value);
    t.alts = [t.value, rest];
    t.value = rest;
  }

  const ranked: (AmountCandidate & { score: number; backed: boolean })[] = [];
  for (const t of tagged) {
    if (t.kind === "saved" || t.kind === "paid") continue;
    const row = rows[t.row]!;
    const rightish = atRowEnd(row, t);
    const decimals = t.raw.includes(".");
    if (!t.kind && !t.currency && !decimals && !rightish) continue;
    let score = t.score;
    if (t.kind === "discount" || t.kind === "charge" || t.kind === "round")
      score = -50;
    if (!t.kind) score = 10 + (t.currency ? 15 : 0) + (decimals ? 5 : 0);
    score += row.height * 40 + row.top * 4;
    const big =
      typical > 0 && score >= 0
        ? Math.min(25, Math.max(0, (row.height / typical - 1.2) * 40))
        : 0;
    score += big;
    ranked.push({
      amount: t.value,
      label: t.label,
      words: t.words,
      score,
      backed: big >= 10 || (t.kind === "total" && t.score >= 70),
    });
  }
  if (!ranked.some((c) => c.label && c.score >= 70)) {
    const plain = ranked.filter((c) => !c.label);
    const max = Math.max(0, ...plain.map((c) => c.amount));
    const repeated =
      tagged.filter((t) => t.value === max && t.kind !== "saved").length > 1;
    for (const c of plain)
      if (c.amount === max) {
        c.score += 30 + (repeated ? 20 : 0);
        if (repeated) c.backed = true;
      }
  }
  ranked.sort((a, b) => b.score - a.score);
  const candidates: AmountCandidate[] = [];
  for (const c of ranked) {
    if (c.score < 0 && candidates.length) continue;
    if (candidates.some((o) => o.amount === c.amount)) continue;
    candidates.push({ amount: c.amount, label: c.label, words: c.words });
    if (candidates.length === 5) break;
  }
  const top0 = candidates[0];
  const other = top0
    ? tagged.find((t) => t.value === top0.amount && t.alts.length > 1)
    : undefined;
  const otherValue = other?.alts.find((v) => v !== other.value);
  if (
    otherValue &&
    doubt.has(otherValue) &&
    !candidates.some((c) => c.amount === otherValue)
  ) {
    if (candidates.length === 5) candidates.pop();
    candidates.splice(1, 0, {
      amount: otherValue,
      label: other!.label,
      words: other!.words,
    });
  }

  const allText = rows.map((r) => r.text).join("\n");
  const usd = money.filter((m) => m.currency === "USD").length;
  const inr = money.filter((m) => m.currency === "INR").length;
  const paymentRow = rows.find((r) =>
    /\b(?:payment\s*(?:mode|method)?|paid\s+(?:via|by|using|with))\b/i.test(
      r.text,
    ),
  );

  const top = candidates[0];
  const best = ranked.find((c) => c.amount === top?.amount);
  const runnerUp = ranked.find((c) => c.amount !== top?.amount);
  const confidence: ReceiptFields["confidence"] =
    best &&
    !(otherValue && doubt.has(otherValue)) &&
    ((best.label && best.score >= 90) ||
      (best.backed && best.score - (runnerUp?.score ?? 0) >= 30))
      ? "high"
      : "low";
  return {
    confidence,
    type: /\b(?:refund(?:ed)?|credited|amount\s+received|money\s+received|reversal)\b/i.test(
      allText,
    )
      ? "credit"
      : "debit",
    currency: usd > inr ? "USD" : "INR",
    amount: top ? { value: top.amount, words: top.words } : null,
    candidates,
    date: findDate(rows, today, usd > inr),
    merchant,
    items: items.map(({ words: _, ...i }) => i),
    itemWords: items.flatMap((i) => i.words),
    paymentText: paymentRow?.text.slice(0, 120) ?? null,
    corrections,
  };
}

export function receiptNote(f: Pick<ReceiptFields, "merchant" | "items">) {
  const names = f.items.map((i) =>
    i.qty && i.qty > 1 ? `${i.qty}× ${i.name}` : i.name,
  );
  let list = "";
  for (const n of names) {
    const next = list ? `${list}, ${n}` : n;
    if (next.length > 90) {
      list += `, +${names.length - names.indexOf(n)} more`;
      break;
    }
    list = next;
  }
  if (f.merchant && list) return `${f.merchant.value} · ${list}`;
  return f.merchant?.value ?? list;
}
