import { format, parseISO } from "date-fns";

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const inrCompact = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  notation: "compact",
  maximumFractionDigits: 1,
});

export const formatAmount = (value?: number | null) =>
  inrFormatter.format((value ?? 0) / 100);
export const formatAmountShort = (value?: number | null) =>
  inrCompact.format((value ?? 0) / 100);
export const formatSignedAmount = (value: number, type: "credit" | "debit") =>
  `${type === "credit" ? "+" : "−"}${formatAmount(value)}`;

export const toAmount = (rupees: number) => Math.round(rupees * 100);
export const fromAmount = (value: number) => value / 100;

export function ymd(d: string | Date) {
  return d instanceof Date ? d.toISOString().slice(0, 10) : d.slice(0, 10);
}

export const todayStr = () => format(new Date(), "yyyy-MM-dd");

export const parseDay = (d: string | Date) => parseISO(ymd(d));

export function dayLabel(d: string | Date) {
  const s = ymd(d);
  const today = todayStr();
  const yest = format(new Date(Date.now() - 86_400_000), "yyyy-MM-dd");
  if (s === today) return "Today";
  if (s === yest) return "Yesterday";
  return format(parseDay(s), "EEE, d MMM yyyy");
}

export const formatDate = (d: string | Date) =>
  format(parseDay(d), "dd/MM/yyyy");

export const shortDate = (d: string | Date) =>
  format(parseDay(d), "d MMM yyyy");

export function pct(n: number | null | undefined, digits = 0) {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return `${n.toFixed(digits)}%`;
}
