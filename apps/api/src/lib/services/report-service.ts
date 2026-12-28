import { db } from "$/db";
import { p, variants } from "$/db/prepared";
import { accountsTable, categoriesTable, transactionsTable } from "$/db/schema";
import { AppError } from "$/lib/errors";
import { bookService } from "$/lib/services/book-service";
import { selectTxns, serialize } from "$/lib/services/transaction-queries";
import { amountOf } from "$/lib/utils/money";
import {
  addDays,
  addMonths,
  daysBetween,
  type Period,
  previousRange,
  type Range,
  rangeFor,
  today,
} from "$/lib/utils/period";
import { REPORT_BASIS } from "$/lib/utils/totals-scope";
import type {
  CalendarQuery,
  ReportSummaryQuery,
} from "$/lib/validations/report-validations";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";

const T = transactionsTable;
const income = sql<string>`coalesce(sum(${T.amount}) filter (where ${T.type} = 'credit'), 0)`;
const expense = sql<string>`coalesce(sum(${T.amount}) filter (where ${T.type} = 'debit'), 0)`;
const dayKey = sql<string>`to_char(${T.date}, 'YYYY-MM-DD')`;
const monthKey = sql<string>`to_char(${T.date}, 'YYYY-MM')`;

type ReportScope = { accountId?: number; eventId?: number; bookId?: number };

const shapeOf = (s: ReportScope) =>
  `${s.accountId ? "A" : ""}${s.eventId ? "E" : ""}${s.bookId ? "B" : ""}` ||
  "all";

const inRange = (s: ReportScope) =>
  and(
    eq(T.userId, p("userId")),
    gte(T.date, p("from")),
    lte(T.date, p("to")),
    s.accountId ? eq(T.accountId, p("accountId")) : undefined,
    s.eventId ? eq(T.eventId, p("eventId")) : undefined,
    s.bookId || !(s.accountId || s.eventId)
      ? bookService.countedCond(p("userId"), s.bookId ? p("bookId") : undefined)
      : undefined,
  );

const perShape = <Q>(
  name: string,
  build: (s: ReportScope, name: string) => Q,
) => {
  const byShape = variants((shape: string) =>
    build(shapeScope(shape), `${name}_${shape}`),
  );
  return (s: ReportScope) => byShape(shapeOf(s));
};

const shapeScope = (shape: string): ReportScope => ({
  accountId: shape.includes("A") ? 1 : undefined,
  eventId: shape.includes("E") ? 1 : undefined,
  bookId: shape.includes("B") ? 1 : undefined,
});

const totalsQuery = perShape("report_totals", (s, name) =>
  db
    .select({ income, expense, count: sql<number>`count(*)::int` })
    .from(T)
    .where(inRange(s))
    .prepare(name),
);

const bucketsQuery = (unit: "day" | "month") =>
  perShape(`report_${unit}s`, (s, name) => {
    const key = unit === "day" ? dayKey : monthKey;
    return db
      .select({ key, income, expense })
      .from(T)
      .where(inRange(s))
      .groupBy(key)
      .prepare(name);
  });
const dayBucketsQuery = bucketsQuery("day");
const monthBucketsQuery = bucketsQuery("month");

const categoriesQuery = perShape("report_categories", (s, name) =>
  db
    .select({
      id: categoriesTable.id,
      name: categoriesTable.name,
      icon: categoriesTable.icon,
      color: categoriesTable.color,
      type: T.type,
      total: sql<string>`sum(${T.amount})`,
      count: sql<number>`count(*)::int`,
    })
    .from(T)
    .innerJoin(categoriesTable, eq(categoriesTable.id, T.categoryId))
    .where(inRange(s))
    .groupBy(categoriesTable.id, T.type)
    .orderBy(desc(sql`sum(${T.amount})`), categoriesTable.id)
    .prepare(name),
);

const accountsQuery = perShape("report_accounts", (s, name) =>
  db
    .select({
      id: accountsTable.id,
      name: accountsTable.name,
      income,
      expense,
      count: sql<number>`count(*)::int`,
    })
    .from(T)
    .innerJoin(accountsTable, eq(accountsTable.id, T.accountId))
    .where(inRange(s))
    .groupBy(accountsTable.id)
    .orderBy(accountsTable.id)
    .prepare(name),
);

const calendarQuery = perShape("report_calendar", (s, name) =>
  db
    .select({ date: T.date, income, expense })
    .from(T)
    .where(inRange(s))
    .groupBy(T.date)
    .orderBy(T.date)
    .prepare(name),
);

const BIGGEST = 5;

const biggestQuery = perShape("report_biggest", (s, name) =>
  selectTxns()
    .where(and(inRange(s), eq(T.type, "debit")))
    .orderBy(desc(T.amount), desc(T.id))
    .limit(BIGGEST)
    .prepare(name),
);

const params = (userId: number, r: Range, s: ReportScope) => ({
  userId,
  from: r.from,
  to: r.to,
  accountId: s.accountId,
  eventId: s.eventId,
  bookId: s.bookId,
});

async function totals(userId: number, r: Range, scope: ReportScope) {
  const [row] = await totalsQuery(scope).execute(params(userId, r, scope));
  const inc = amountOf(row?.income);
  const exp = amountOf(row?.expense);
  return { income: inc, expense: exp, net: inc - exp, count: row?.count ?? 0 };
}

function bucketUnit(r: Range): "day" | "month" {
  return daysBetween(r.from, r.to) > 62 ? "month" : "day";
}

function bucketKeys(r: Range, unit: "day" | "month") {
  const keys: string[] = [];
  if (unit === "day") {
    for (let d = r.from; d <= r.to; d = addDays(d, 1)) keys.push(d);
  } else {
    for (let d = `${r.from.slice(0, 7)}-01`; d <= r.to; d = addMonths(d, 1, 1))
      keys.push(d.slice(0, 7));
  }
  return keys;
}

async function summary(
  userId: number,
  period: Period,
  r: Range,
  scope: ReportScope,
) {
  const prev = previousRange(period, r);
  const unit = bucketUnit(r);
  const buckets = unit === "day" ? dayBucketsQuery : monthBucketsQuery;
  const args = params(userId, r, scope);

  const [current, previous, bucketRows, categoryRows, accountRows] =
    await Promise.all([
      totals(userId, r, scope),
      totals(userId, prev, scope),
      buckets(scope).execute(args),
      categoriesQuery(scope).execute(args),
      accountsQuery(scope).execute(args),
    ]);

  const byKey = new Map(bucketRows.map((b) => [b.key, b]));
  const nowKey = unit === "day" ? today() : today().slice(0, 7);
  let cumulative = 0;
  const series = bucketKeys(r, unit).map((key) => {
    const b = byKey.get(key);
    const inc = amountOf(b?.income);
    const exp = amountOf(b?.expense);
    cumulative += exp;
    const future = key > nowKey && !b;
    return {
      key,
      income: inc,
      expense: exp,
      cumulativeExpense: future ? null : cumulative,
    };
  });

  const end = r.to < today() ? r.to : today();
  const days = Math.max(
    1,
    daysBetween(r.from, end < r.from ? r.from : end) + 1,
  );

  const categories = categoryRows.map((c) => ({
    ...c,
    total: amountOf(c.total),
  }));
  return {
    range: r,
    previousRange: prev,
    unit,
    basis: REPORT_BASIS,
    current,
    previous,
    byAccount: accountRows.map((a) => ({
      ...a,
      income: amountOf(a.income),
      expense: amountOf(a.expense),
    })),
    savingsRate:
      current.income > 0 ? (current.net / current.income) * 100 : null,
    avgDailyExpense: current.expense / days,
    buckets: series,
    expenseByCategory: categories.filter((c) => c.type === "debit"),
    incomeByCategory: categories.filter((c) => c.type === "credit"),
  };
}

async function calendar(userId: number, month: string, scope: ReportScope) {
  const { from, to } = rangeFor("month", `${month}-01`);
  const rows = await calendarQuery(scope).execute(
    params(userId, { from, to }, scope),
  );
  return {
    from,
    to,
    days: rows.map((d) => ({
      date: d.date,
      income: amountOf(d.income),
      expense: amountOf(d.expense),
    })),
  };
}

class ReportService {
  summary(
    userId: number,
    { period = "month", date, from, to, ...scope }: ReportSummaryQuery,
  ) {
    if (period !== "custom")
      return summary(userId, period, rangeFor(period, date ?? today()), scope);
    if (!from || !to || from > to)
      throw new AppError(400, "Pick a valid from/to date range");
    return summary(userId, period, { from, to }, scope);
  }

  calendar(
    userId: number,
    { month = today().slice(0, 7), ...scope }: CalendarQuery,
  ) {
    return calendar(userId, month, scope);
  }

  async biggest(
    userId: number,
    { month = today().slice(0, 7), ...scope }: CalendarQuery,
  ) {
    const range = rangeFor("month", `${month}-01`);
    const rows = await biggestQuery(scope).execute(
      params(userId, range, scope),
    );
    return rows.map(serialize);
  }
}

export const reportService = new ReportService();
