import {
  APP_CURRENCY,
  APP_LOCALE,
  CURRENCY_SYMBOL,
} from "$/lib/utils/currency";

/**
 * Amounts are integers in minor units everywhere (same rule as web and
 * API); they only become "₹1,23,456.00" here. The currency and its symbol
 * come from `$/lib/utils/currency`, never a literal on a screen.
 */
export { CURRENCY_SYMBOL };

const money = new Intl.NumberFormat(APP_LOCALE, {
  style: "currency",
  currency: APP_CURRENCY,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const formatAmount = (value?: number | string | null) =>
  money.format(Number(value ?? 0) / 100);

/** "+₹500.00" for credits, "−₹500.00" for debits. */
export const formatSignedAmount = (value: number, type: "credit" | "debit") =>
  `${type === "credit" ? "+" : "−"}${formatAmount(Math.abs(value))}`;

/** "2026-12-04" → "4 Dec" (or "4 Dec 2025" outside this year). */
export function formatDay(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  const label = `${d} ${months[(m ?? 1) - 1]}`;
  return y === new Date().getFullYear() ? label : `${label} ${y}`;
}

const istDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });

/** A timestamp (ISO string or Date) → its day in Asia/Kolkata, as
 * `formatDay` shows it. Slicing the ISO string would give the UTC day. */
export const formatDayOf = (at: unknown) =>
  formatDay(istDay.format(new Date(at as string | Date)));

/** Typed rupees ("1,234.5") → paise (123450); 0 when not a number. */
export function toAmount(text: string) {
  const n = Number(text.replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
}

/** Paise → editable rupees ("1234.5"). */
export const fromAmount = (paise: number) => String(Math.abs(paise) / 100);

/** ₹12,340 · ₹1.2L · ₹3.4Cr (whole rupees), for tight spots. */
export function formatAmountShort(value?: number | null) {
  const rupees = Number(value ?? 0) / 100;
  const sign = rupees < 0 ? "−" : "";
  const r = Math.abs(rupees);
  const trim = (v: number) => String(Number(v.toFixed(v >= 10 ? 1 : 2)));
  const sym = CURRENCY_SYMBOL;
  if (r >= 1e7) return `${sign}${sym}${trim(r / 1e7)}Cr`;
  if (r >= 1e5) return `${sign}${sym}${trim(r / 1e5)}L`;
  return `${sign}${sym}${Math.round(r).toLocaleString(APP_LOCALE)}`;
}
