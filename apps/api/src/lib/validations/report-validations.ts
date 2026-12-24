import { periods } from "$/lib/utils/period";
import { tEnum } from "$/lib/utils/schema";
import { t } from "elysia";

import { tDate, tMonth } from "./_common";

const scope = {
  accountId: t.Optional(t.Numeric({ minimum: 1 })),
  eventId: t.Optional(t.Numeric({ minimum: 1 })),
  bookId: t.Optional(t.Numeric({ minimum: 1 })),
};

export const ReportSummaryQuerySchema = t.Object({
  period: t.Optional(tEnum(periods)),
  date: t.Optional(tDate),
  from: t.Optional(tDate),
  to: t.Optional(tDate),
  ...scope,
});
export const CalendarQuerySchema = t.Object({
  month: t.Optional(tMonth),
  ...scope,
});

export type ReportSummaryQuery = typeof ReportSummaryQuerySchema.static;
export type CalendarQuery = typeof CalendarQuerySchema.static;
