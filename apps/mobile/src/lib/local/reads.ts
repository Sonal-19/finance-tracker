import {
  addDays,
  byDefault,
  daysBetween,
  get,
  type LocalTxn,
  monthRange,
  todayYmd,
} from "./store";

/* Reads for account-free mode, in the API's exact shapes (`local.ts`). */

/** Transactions in one book, else in the books that count in the user's
 * totals (the API's `bookService.countedCond`). */
const counted = (bookId?: number) => {
  if (bookId) return get().txns.filter((t) => t.bookId === bookId);
  const included = new Set(
    get()
      .books.filter((b) => b.totals === "included")
      .map((b) => b.id),
  );
  return get().txns.filter((t) => included.has(t.bookId));
};

/** Transactions matching the Transactions tab's filters (every book unless
 * `bookId`). */
export type LocalTxnFilters = {
  type?: "credit" | "debit";
  bookId?: number;
  categoryIds?: string;
  from?: string;
  to?: string;
  q?: string;
};
function filterTxns(f: LocalTxnFilters) {
  const s = get();
  const cats = f.categoryIds
    ? new Set(f.categoryIds.split(",").map(Number))
    : null;
  const q = f.q?.trim().toLowerCase();
  return s.txns.filter((t) => {
    if (f.type && t.type !== f.type) return false;
    if (f.bookId && t.bookId !== f.bookId) return false;
    if (cats && !cats.has(t.categoryId)) return false;
    if (f.from && t.date < f.from) return false;
    if (f.to && t.date > f.to) return false;
    if (q) {
      const cat = s.categories.find((c) => c.id === t.categoryId)?.name ?? "";
      if (!`${t.note ?? ""} ${cat}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });
}

const newestFirst = (a: LocalTxn, b: LocalTxn) =>
  a.date === b.date ? b.id - a.id : a.date < b.date ? 1 : -1;

function txnView(t: LocalTxn) {
  const s = get();
  const c = s.categories.find((x) => x.id === t.categoryId);
  const a = s.accounts.find((x) => x.id === t.accountId);
  const b = s.books.find((x) => x.id === t.bookId);
  return {
    id: t.id,
    type: t.type,
    amount: t.amount,
    date: t.date,
    note: t.note,
    originalAmount: null,
    originalCurrency: null,
    fxRate: null,
    recurringId: null,
    splitId: null,
    sharedSplitId: null,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
    clientId: t.clientId,
    attachmentCount: 0,
    category: {
      id: t.categoryId,
      name: c?.name ?? "Other",
      icon: c?.icon ?? "circle-ellipsis",
      color: c?.color ?? "#64748b",
    },
    account: {
      id: t.accountId,
      name: a?.name ?? "",
      icon: a?.icon ?? "landmark",
      color: a?.color ?? "#2563eb",
    },
    book: {
      id: t.bookId,
      name: b?.name ?? "",
      icon: b?.icon ?? "book-open",
      color: b?.color ?? "#2563eb",
      totals: b?.totals ?? "included",
    },
    event: null,
  };
}

const sums = (rows: LocalTxn[]) => {
  let income = 0;
  let expense = 0;
  for (const t of rows)
    if (t.type === "credit") income += t.amount;
    else expense += t.amount;
  return { income, expense };
};

function categoryTotals(rows: LocalTxn[]) {
  const s = get();
  const map = new Map<
    string,
    {
      id: number;
      name: string;
      icon: string;
      color: string;
      type: "credit" | "debit";
      total: number;
      count: number;
    }
  >();
  for (const t of rows) {
    const key = `${t.categoryId}:${t.type}`;
    const c = s.categories.find((x) => x.id === t.categoryId);
    const row = map.get(key) ?? {
      id: t.categoryId,
      name: c?.name ?? "Other",
      icon: c?.icon ?? "circle-ellipsis",
      color: c?.color ?? "#64748b",
      type: t.type,
      total: 0,
      count: 0,
    };
    row.total += t.amount;
    row.count += 1;
    map.set(key, row);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

function accountBalances() {
  const s = get();
  return [...s.accounts].sort(byDefault).map((a) => {
    const rows = s.txns.filter((t) => t.accountId === a.id);
    const { income, expense } = sums(rows);
    return {
      ...a,
      userId: 0,
      balance: a.openingBalance + income - expense,
      income,
      expense,
      transfersOut: 0,
      transfersIn: 0,
      usage: rows.length,
    };
  });
}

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
    const dayTotals: Record<string, { income: number; expense: number }> = {};
    for (const d of new Set(items.map((i) => i.date)))
      dayTotals[d] = sums(all.filter((t) => t.date === d));
    return {
      items: items.map(txnView),
      hasMore: all.length > offset + limit,
      totals: { count: all.length, income, expense },
      dayTotals,
    };
  },

  /** The list with the Transactions tab's filters (like the API). */
  txnList: (f: LocalTxnFilters, offset: number, limit: number) => {
    const all = filterTxns(f).sort(newestFirst);
    const items = all.slice(offset, offset + limit);
    const { income, expense } = sums(all);
    const dayTotals: Record<string, { income: number; expense: number }> = {};
    for (const d of new Set(items.map((i) => i.date)))
      dayTotals[d] = sums(all.filter((t) => t.date === d));
    return {
      items: items.map(txnView),
      hasMore: all.length > offset + limit,
      totals: { count: all.length, income, expense },
      dayTotals,
    };
  },

  /** `GET /transactions/summary` on the phone. */
  txnSummary: (f: LocalTxnFilters, previous?: { from: string; to: string }) => {
    const rows = filterTxns(f);
    const { income, expense } = sums(rows);
    const byDay = new Map<string, LocalTxn[]>();
    for (const t of rows) byDay.set(t.date, [...(byDay.get(t.date) ?? []), t]);
    const prev = previous ? sums(filterTxns({ ...f, ...previous })) : null;
    return {
      totals: { count: rows.length, income, expense },
      previous: prev,
      days: [...byDay].map(([date, list]) => ({ date, ...sums(list) })),
      categories: categoryTotals(rows).sort((a, b) => b.total - a.total),
    };
  },

  transaction: (id: number) => {
    const t = get().txns.find((x) => x.id === id);
    return t ? txnView(t) : null;
  },

  summary: (period: "month" | "day", bookId?: number) => {
    const today = todayYmd();
    const range =
      period === "day" ? { from: today, to: today } : monthRange(today);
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
      current,
      previous: total(inRange(previousRange)),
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
