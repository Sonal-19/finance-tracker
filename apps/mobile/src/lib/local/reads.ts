import { REPORT_BASIS, TOTALS_SCOPE } from "$/lib/utils/totals-scope";

import {
  accountBalances,
  categoryTotals,
  counted,
  filterTxns,
  type LocalTxnFilters,
  newestFirst,
  sums,
  txnView,
} from "./filters";
import {
  addDays,
  byDefault,
  daysBetween,
  get,
  type LocalTxn,
  monthRange,
  todayYmd,
} from "./store";

export const localApi = {
  me: () => ({
    id: 0,
    name: get().name,
    email: "",
    username: null,
    role: "user" as const,
    status: "active" as const,
    monthlyBudget: get().monthlyBudget,
    guest: true as const,
  }),

  transactions: (offset: number, limit: number, bookId?: number) => {
    const all = get()
      .txns.filter((t) => !bookId || t.bookId === bookId)
      .sort(newestFirst);
    const items = all.slice(offset, offset + limit);
    const { income, expense } = sums(all);
    const dayTotals = [...new Set(items.map((i) => i.date))].map((date) => ({
      date,
      ...sums(all.filter((t) => t.date === date)),
    }));
    return {
      items: items.map(txnView),
      hasMore: all.length > offset + limit,
      scope: TOTALS_SCOPE,
      totals: { count: all.length, income, expense },
      dayTotals,
    };
  },

  txnList: (f: LocalTxnFilters, offset: number, limit: number) => {
    const all = filterTxns(f).sort(newestFirst);
    const items = all.slice(offset, offset + limit);
    const { income, expense } = sums(all);
    const dayTotals = [...new Set(items.map((i) => i.date))].map((date) => ({
      date,
      ...sums(all.filter((t) => t.date === date)),
    }));
    return {
      items: items.map(txnView),
      hasMore: all.length > offset + limit,
      scope: TOTALS_SCOPE,
      totals: { count: all.length, income, expense },
      dayTotals,
    };
  },

  txnSummary: (f: LocalTxnFilters, previous?: { from: string; to: string }) => {
    const rows = filterTxns(f);
    const { income, expense } = sums(rows);
    const byDay = new Map<string, LocalTxn[]>();
    for (const t of rows) byDay.set(t.date, [...(byDay.get(t.date) ?? []), t]);
    const prev = previous ? sums(filterTxns({ ...f, ...previous })) : null;
    const accounts = get().accounts.flatMap((a) => {
      const mine = rows.filter((t) => t.accountId === a.id);
      return mine.length ? [{ id: a.id, name: a.name, ...sums(mine) }] : [];
    });
    return {
      scope: TOTALS_SCOPE,
      totals: { count: rows.length, income, expense },
      previous: prev,
      days: [...byDay].map(([date, list]) => ({ date, ...sums(list) })),
      categories: categoryTotals(rows).sort((a, b) => b.total - a.total),
      accounts,
    };
  },

  transaction: (id: number) => {
    const t = get().txns.find((x) => x.id === id);
    return t ? txnView(t) : null;
  },

  biggest: (month: string, bookId?: number) =>
    counted(bookId)
      .filter((t) => t.type === "debit" && t.date.startsWith(month))
      .sort((a, b) => b.amount - a.amount || b.id - a.id)
      .slice(0, 5)
      .map(txnView),

  summary: (period: "month" | "day", bookId?: number, date?: string) => {
    const today = todayYmd();
    const range =
      period === "day" ? { from: today, to: today } : monthRange(date ?? today);
    const previousRange =
      period === "day"
        ? { from: addDays(today, -1), to: addDays(today, -1) }
        : monthRange(addDays(range.from, -1));
    const inRange = (r: { from: string; to: string }) =>
      counted(bookId).filter((t) => t.date >= r.from && t.date <= r.to);
    const total = (rows: LocalTxn[]) => {
      const { income, expense } = sums(rows);
      return { income, expense, net: income - expense, count: rows.length };
    };
    const rows = inRange(range);
    const current = total(rows);
    let cumulative = 0;
    const buckets: {
      key: string;
      income: number;
      expense: number;
      cumulativeExpense: number | null;
    }[] = [];
    for (let d = range.from; d <= range.to; d = addDays(d, 1)) {
      const day = sums(rows.filter((t) => t.date === d));
      cumulative += day.expense;
      buckets.push({
        key: d,
        ...day,
        cumulativeExpense: d > today ? null : cumulative,
      });
    }
    const end = range.to < today ? range.to : today;
    const days = Math.max(1, daysBetween(range.from, end) + 1);
    const categories = categoryTotals(rows);
    return {
      range,
      previousRange,
      unit: "day" as const,
      basis: REPORT_BASIS,
      current,
      previous: total(inRange(previousRange)),
      byAccount: get().accounts.flatMap((a) => {
        const mine = rows.filter((t) => t.accountId === a.id);
        return mine.length
          ? [{ id: a.id, name: a.name, ...sums(mine), count: mine.length }]
          : [];
      }),
      savingsRate:
        current.income > 0 ? (current.net / current.income) * 100 : null,
      avgDailyExpense: current.expense / days,
      buckets,
      expenseByCategory: categories.filter((c) => c.type === "debit"),
      incomeByCategory: categories.filter((c) => c.type === "credit"),
    };
  },

  balance: () => ({
    balance: accountBalances()
      .filter((a) => a.status === "active")
      .reduce((s, a) => s + a.balance, 0),
  }),

  accounts: () => {
    const accounts = accountBalances();
    const active = accounts.filter((a) => a.status === "active");
    return {
      accounts,
      total: active.reduce((s, a) => s + a.balance, 0),
      assets: active
        .filter((a) => a.balance > 0)
        .reduce((s, a) => s + a.balance, 0),
      liabilities: -active
        .filter((a) => a.balance < 0)
        .reduce((s, a) => s + a.balance, 0),
    };
  },

  categories: () => {
    const s = get();
    return [...s.categories]
      .sort((a, b) =>
        a.type === b.type ? a.id - b.id : a.type < b.type ? -1 : 1,
      )
      .map((c) => ({
        ...c,
        txnCount: s.txns.filter((t) => t.categoryId === c.id).length,
      }));
  },

  books: () => {
    const s = get();
    return [...s.books].sort(byDefault).map((b) => {
      const rows = s.txns.filter((t) => t.bookId === b.id);
      const { income, expense } = sums(rows);
      return {
        ...b,
        userId: 0,
        spent: expense,
        received: income,
        outstanding: expense - income,
        count: rows.length,
        pendingClaims: 0,
        usage: rows.length,
      };
    });
  },

  budgets: (bookId?: number) => {
    const s = get();
    const today = todayYmd();
    const range = monthRange(today);
    const spentBy = new Map<number, number>();
    for (const t of counted(bookId))
      if (t.type === "debit" && t.date >= range.from && t.date <= range.to)
        spentBy.set(t.categoryId, (spentBy.get(t.categoryId) ?? 0) + t.amount);
    const totalSpent = [...spentBy.values()].reduce((a, b) => a + b, 0);
    return {
      month: today.slice(0, 7),
      range,
      overall: { budget: s.monthlyBudget, spent: totalSpent },
      categories: s.budgets
        .map((b) => {
          const c = s.categories.find((x) => x.id === b.categoryId);
          return {
            id: b.id,
            amount: b.amount,
            category: {
              id: b.categoryId,
              name: c?.name ?? "",
              icon: c?.icon ?? "circle-ellipsis",
              color: c?.color ?? "#64748b",
            },
            spent: spentBy.get(b.categoryId) ?? 0,
          };
        })
        .sort((a, b) => a.category.name.localeCompare(b.category.name)),
    };
  },
};
