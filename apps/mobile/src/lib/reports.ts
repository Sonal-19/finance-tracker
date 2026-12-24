import { useQuery } from "@tanstack/react-query";

import { api, call } from "./api";
import { localApi } from "./local";
import { overlayTxns, useOutbox } from "./outbox";
import { bookKey, either } from "./queries";

// Leave `date` out for the current month, so every screen shares one cache entry.
export const useMonthSummary = (bookId?: number, date?: string) =>
  useQuery({
    queryKey: [
      "reports",
      "summary",
      "month",
      ...bookKey(bookId),
      ...(date ? [date] : []),
    ],
    queryFn: () =>
      either(
        () =>
          call(
            api.reports.summary.get({
              query: { period: "month", bookId, date },
            }),
          ),
        () => localApi.summary("month", bookId, date),
      ),
  });

export function useBiggest(month: string, bookId?: number) {
  const ops = useOutbox((s) => s.ops);
  const idMap = useOutbox((s) => s.idMap);
  const q = useQuery({
    queryKey: ["reports", "biggest", month, ...bookKey(bookId)],
    queryFn: () =>
      either(
        () => call(api.reports.biggest.get({ query: { month, bookId } })),
        () => localApi.biggest(month, bookId),
      ),
  });
  return overlayTxns(q.data ?? [], ops, idMap, false);
}

export const useTodaySummary = (bookId?: number) =>
  useQuery({
    queryKey: ["reports", "summary", "day", ...bookKey(bookId)],
    queryFn: () =>
      either(
        () =>
          call(api.reports.summary.get({ query: { period: "day", bookId } })),
        () => localApi.summary("day", bookId),
      ),
  });

export const useTotalBalance = () =>
  useQuery({
    queryKey: ["reports", "balance"],
    queryFn: () =>
      either(() => call(api.reports.balance.get()), localApi.balance),
  });
