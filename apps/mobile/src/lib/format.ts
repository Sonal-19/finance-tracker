import {
  APP_CURRENCY,
  APP_LOCALE,
  CURRENCY_SYMBOL,
} from "$/lib/utils/currency";

export { CURRENCY_SYMBOL };

const money = new Intl.NumberFormat(APP_LOCALE, {
  style: "currency",
  currency: APP_CURRENCY,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const formatAmount = (value?: number | string | null) =>
  money.format(Number(value ?? 0) / 100);

export const HIDDEN_AMOUNT = `${CURRENCY_SYMBOL}****`;

export const formatSignedAmount = (value: number, type: "credit" | "debit") =>
  `${type === "credit" ? "+" : "−"}${formatAmount(Math.abs(value))}`;

export function formatDay(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  const label = `${d} ${months[(m ?? 1) - 1]}`;
  return y === new Date().getFullYear() ? label : `${label} ${y}`;
}

const istDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });

export const formatDayOf = (at: unknown) =>
  formatDay(istDay.format(new Date(at as string | Date)));

export function toAmount(text: string) {
  const n = Number(text.replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
}

export const fromAmount = (paise: number) => String(Math.abs(paise) / 100);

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
