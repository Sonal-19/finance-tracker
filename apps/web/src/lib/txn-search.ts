import type { TxnFilters } from "@/hooks/use-transactions";
import type { Mode } from "@/lib/txn-period";

// Kept apart from txn-period: the route's validateSearch ships with the
// main bundle, the period helpers only with the page.

export type TxnSearch = TxnFilters & {
  /** How much is listed at once. Absent = a month; "all" = everything. A from/to range wins over it. */
  period?: Exclude<Mode, "month"> | "all";
  /** First day of the period shown. Absent = the period today is in. */
  date?: string;
  /** 1-based; only there when a period has more than one page. */
  page?: number;
};

/** The transactions page's URL search, cleaned. */
export function parseTxnSearch(s: Record<string, unknown>): TxnSearch {
  const str = (k: string) =>
    typeof s[k] === "string" && s[k] ? (s[k] as string) : undefined;
  const type = str("type");
  const num = (k: string) => {
    const n = Number(s[k]);
    return Number.isInteger(n) && n >= 0 && s[k] !== undefined && s[k] !== ""
      ? n
      : undefined;
  };
  const period = str("period");
  const date = str("date");
  const page = num("page");
  return {
    accountId: num("accountId") || undefined,
    eventId: num("eventId"),
    type: type === "credit" || type === "debit" ? type : undefined,
    categoryIds: str("categoryIds"),
    from: str("from"),
    to: str("to"),
    q: str("q"),
    period:
      period === "day" ||
      period === "week" ||
      period === "year" ||
      period === "all"
        ? period
        : undefined,
    date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined,
    page: page && page > 1 ? page : undefined,
  };
}
