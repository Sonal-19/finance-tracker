import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { api, call } from "@/lib/api";
import { qk } from "@/lib/query-keys";

export type Period = "day" | "week" | "month" | "year" | "custom";

export const useSummary = (q: {
  period: Period;
  date?: string;
  from?: string;
  to?: string;
  accountId?: number;
  eventId?: number;
  bookId?: number;
}) =>
  useQuery({
    queryKey: qk.reports.summary(q),
    queryFn: () => call(api.reports.summary.get({ query: q })),
    placeholderData: keepPreviousData,
    enabled: q.period !== "custom" || (!!q.from && !!q.to),
  });

export type Summary = NonNullable<ReturnType<typeof useSummary>["data"]>;

export const useCalendar = (
  month: string,
  accountId?: number,
  bookId?: number,
) =>
  useQuery({
    queryKey: qk.reports.calendar(month, accountId, bookId),
    queryFn: () =>
      call(api.reports.calendar.get({ query: { month, accountId, bookId } })),
    placeholderData: keepPreviousData,
  });

export const useBalance = () =>
  useQuery({
    queryKey: qk.reports.balance,
    queryFn: () => call(api.reports.balance.get()),
  });
