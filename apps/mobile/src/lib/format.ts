/**
 * Amounts are integers in paise everywhere (same rule as web and API);
 * they only become "₹1,23,456.00" here.
 */
const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const formatAmount = (value?: number | string | null) =>
  inr.format(Number(value ?? 0) / 100);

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
