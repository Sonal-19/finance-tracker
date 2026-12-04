import { uuid } from "expo";
import Storage from "expo-sqlite/kv-store";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  DEFAULT_ACCOUNTS,
  DEFAULT_BOOK,
  DEFAULT_CATEGORIES,
} from "$/lib/utils/defaults";
import type { AccountType } from "./icons";

/**
 * The account-free mode: everything lives on this phone, in SQLite, and
 * nothing is sent anywhere. The hooks in `queries.ts` / `manage.ts` answer
 * from here instead of the API, in exactly the API's shapes (`localApi`
 * below), so every screen works the same. Signing up or in later moves it
 * all into the account (`lib/upgrade.ts`).
 *
 * Same rules as the server: amounts in paise, dates `yyyy-MM-dd` in
 * Asia/Kolkata, the default payment method and book when none is picked,
 * and only `included` books count in totals and budgets.
 */

type Timestamp = string;

export type LocalCategory = {
  id: number;
  name: string;
  type: "credit" | "debit";
  icon: string;
  color: string;
  origin: "system" | "custom";
};

export type LocalAccount = {
  id: number;
  name: string;
  type: AccountType;
  icon: string;
  color: string;
  openingBalance: number;
  status: "active" | "archived";
  archivedAt: Timestamp | null;
  defaultSince: Timestamp | null;
  createdAt: Timestamp;
};

export type LocalBook = {
  id: number;
  name: string;
  icon: string;
  color: string;
  note: string | null;
  totals: "included" | "separate";
  status: "active" | "archived";
  archivedAt: Timestamp | null;
  defaultSince: Timestamp | null;
  createdAt: Timestamp;
};

export type LocalTxn = {
  id: number;
  type: "credit" | "debit";
  amount: number;
  date: string;
  note: string | null;
  categoryId: number;
  accountId: number;
  bookId: number;
  /** Sent as `clientId` when moved into an account, so a retry never doubles it. */
  clientId: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type LocalBudget = { id: number; categoryId: number; amount: number };

type Data = {
  categories: LocalCategory[];
  accounts: LocalAccount[];
  books: LocalBook[];
  txns: LocalTxn[];
  budgets: LocalBudget[];
  monthlyBudget: number | null;
  name: string;
  seq: number;
  seeded: boolean;
};

const empty = (): Data => ({
  categories: [],
  accounts: [],
  books: [],
  txns: [],
  budgets: [],
  monthlyBudget: null,
  name: "",
  seq: 0,
  seeded: false,
});

export const useLocal = create<Data & { hydrated: boolean }>()(
  persist(
    (): Data & { hydrated: boolean } => ({ ...empty(), hydrated: false }),
    {
      name: "local-books",
      storage: createJSONStorage(() => Storage),
      partialize: ({ hydrated: _h, ...data }) =>
        data as Data & { hydrated: boolean },
      onRehydrateStorage: () => () => useLocal.setState({ hydrated: true }),
    },
  ),
);

const get = () => useLocal.getState();
const now = () => new Date().toISOString();

/** Waits for SQLite to be read, so nothing is answered from an empty store. */
export async function localReady() {
  if (get().hydrated) return;
  await new Promise<void>((resolve) => {
    const stop = useLocal.subscribe((s) => {
      if (s.hydrated) {
        stop();
        resolve();
      }
    });
  });
}

/** Today in the app's time zone (the server's APP_TZ). */
export const todayYmd = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
    new Date(),
  );

const pad = (n: number) => String(n).padStart(2, "0");
function monthRange(anchor: string) {
  const [y, m] = anchor.split("-").map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(last)}` };
}
function addDays(s: string, n: number) {
  const d = new Date(`${s}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const daysBetween = (a: string, b: string) =>
  Math.round(
    (new Date(`${b}T00:00:00Z`).getTime() -
      new Date(`${a}T00:00:00Z`).getTime()) /
      86_400_000,
  );

/* ── seeding ─────────────────────────────────────────────────────────── */

/** A new guest starts with the same categories, methods and book as a new account. */
export function seedLocal(name = "") {
  if (get().seeded) return;
  let seq = 0;
  const at = now();
  const categories = (["credit", "debit"] as const).flatMap((type) =>
    DEFAULT_CATEGORIES[type].map(
      (c): LocalCategory => ({ ...c, id: ++seq, type, origin: "system" }),
    ),
  );
  const accounts = DEFAULT_ACCOUNTS.map(
    ({ isDefault, ...a }): LocalAccount => ({
      ...a,
      id: ++seq,
      openingBalance: 0,
      status: "active",
      archivedAt: null,
      defaultSince: isDefault ? at : null,
      createdAt: at,
    }),
  );
  const books: LocalBook[] = [
    {
      ...DEFAULT_BOOK,
      id: ++seq,
      note: null,
      totals: "included",
      status: "active",
      archivedAt: null,
      defaultSince: at,
      createdAt: at,
    },
  ];
  useLocal.setState({
    ...empty(),
    categories,
    accounts,
    books,
    name,
    seq,
    seeded: true,
  });
}

/** Everything on the device is gone (after moving it into an account, or on reset). */
export function wipeLocal() {
  useLocal.setState({ ...empty() });
}

const nextId = () => {
  const id = get().seq + 1;
  useLocal.setState({ seq: id });
  return id;
};

/* ── reads, in the API's shapes ──────────────────────────────────────── */

const byDefault = <T extends { defaultSince: string | null; id: number }>(
  a: T,
  b: T,
) =>
  a.defaultSince && !b.defaultSince
    ? -1
    : !a.defaultSince && b.defaultSince
      ? 1
      : a.id - b.id;

export const defaultAccountId = () =>
  [...get().accounts.filter((a) => a.status === "active")].sort(byDefault)[0]
    ?.id ?? 0;
export const defaultBookId = () =>
  [...get().books.filter((b) => b.status === "active")].sort(byDefault)[0]
    ?.id ?? 0;

/** Transactions in books that count in the user's totals. */
const counted = () => {
  const included = new Set(
    get()
      .books.filter((b) => b.totals === "included")
      .map((b) => b.id),
  );
  return get().txns.filter((t) => included.has(t.bookId));
};

/** Transactions matching the Transactions tab's filters (every book). */
export type LocalTxnFilters = {
  type?: "credit" | "debit";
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

  transactions: (offset: number, limit: number) => {
    const all = [...get().txns].sort(newestFirst);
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

  /** The list with the Transactions tab's filters (every book, like the API). */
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

  summary: (period: "month" | "day") => {
    const today = todayYmd();
    const range =
      period === "day" ? { from: today, to: today } : monthRange(today);
    const previousRange =
      period === "day"
        ? { from: addDays(today, -1), to: addDays(today, -1) }
        : monthRange(addDays(range.from, -1));
    const inRange = (r: { from: string; to: string }) =>
      counted().filter((t) => t.date >= r.from && t.date <= r.to);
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

  budgets: () => {
    const s = get();
    const today = todayYmd();
    const range = monthRange(today);
    const spentBy = new Map<number, number>();
    for (const t of counted())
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

/* ── writes ──────────────────────────────────────────────────────────── */

const refuse = (message: string) => {
  throw new Error(message);
};

export const localWrite = {
  saveTxn(
    body: {
      type: "credit" | "debit";
      amount: number;
      categoryId: number;
      accountId?: number;
      bookId?: number;
      date: string;
      note?: string | null;
    },
    id?: number,
  ) {
    const at = now();
    const row = {
      type: body.type,
      amount: body.amount,
      date: body.date,
      note: body.note ?? null,
      categoryId: body.categoryId,
      accountId: body.accountId ?? defaultAccountId(),
      bookId: body.bookId ?? defaultBookId(),
    };
    if (id) {
      useLocal.setState((s) => ({
        txns: s.txns.map((t) =>
          t.id === id ? { ...t, ...row, updatedAt: at } : t,
        ),
      }));
      return id;
    }
    const newId = nextId();
    useLocal.setState((s) => ({
      txns: [
        ...s.txns,
        {
          ...row,
          id: newId,
          clientId: uuid.v4(),
          createdAt: at,
          updatedAt: at,
        },
      ],
    }));
    return newId;
  },

  deleteTxn(id: number) {
    useLocal.setState((s) => ({ txns: s.txns.filter((t) => t.id !== id) }));
  },

  saveCategory(body: {
    id?: number;
    name: string;
    type: "credit" | "debit";
    icon: string;
    color: string;
  }) {
    const { id, ...rest } = body;
    const name = rest.name.trim();
    if (
      get().categories.some(
        (c) =>
          c.id !== id &&
          c.type === rest.type &&
          c.name.toLowerCase() === name.toLowerCase(),
      )
    )
      refuse(`You already have a category called ${name}`);
    if (id)
      useLocal.setState((s) => ({
        categories: s.categories.map((c) =>
          c.id === id ? { ...c, name, icon: rest.icon, color: rest.color } : c,
        ),
      }));
    else
      useLocal.setState((s) => ({
        categories: [
          ...s.categories,
          { ...rest, name, id: nextId(), origin: "custom" },
        ],
      }));
  },

  deleteCategory(id: number, reassignTo?: number) {
    const used = get().txns.some((t) => t.categoryId === id);
    if (used && !reassignTo)
      refuse("This category has entries. Pick one to move them to.");
    useLocal.setState((s) => ({
      txns: reassignTo
        ? s.txns.map((t) =>
            t.categoryId === id ? { ...t, categoryId: reassignTo } : t,
          )
        : s.txns,
      budgets: s.budgets.filter((b) => b.categoryId !== id),
      categories: s.categories.filter((c) => c.id !== id),
    }));
  },

  saveAccount(body: {
    id?: number;
    name: string;
    type: AccountType;
    icon: string;
    color: string;
    openingBalance: number;
  }) {
    const { id, ...rest } = body;
    if (id)
      useLocal.setState((s) => ({
        accounts: s.accounts.map((a) => (a.id === id ? { ...a, ...rest } : a)),
      }));
    else
      useLocal.setState((s) => ({
        accounts: [
          ...s.accounts,
          {
            ...rest,
            id: nextId(),
            status: "active",
            archivedAt: null,
            defaultSince: s.accounts.length ? null : now(),
            createdAt: now(),
          },
        ],
      }));
  },

  accountAction(
    id: number,
    action: "archive" | "restore" | "default" | "delete",
  ) {
    lifecycle("accounts", id, action, (t) => t.accountId === id);
  },

  saveBook(body: {
    id?: number;
    name: string;
    icon: string;
    color: string;
    note?: string | null;
    totals: "included" | "separate";
  }) {
    const { id, ...rest } = body;
    const row = { ...rest, note: rest.note ?? null };
    if (id)
      useLocal.setState((s) => ({
        books: s.books.map((b) => (b.id === id ? { ...b, ...row } : b)),
      }));
    else
      useLocal.setState((s) => ({
        books: [
          ...s.books,
          {
            ...row,
            id: nextId(),
            status: "active",
            archivedAt: null,
            defaultSince: s.books.length ? null : now(),
            createdAt: now(),
          },
        ],
      }));
  },

  bookAction(id: number, action: "archive" | "restore" | "default" | "delete") {
    lifecycle("books", id, action, (t) => t.bookId === id);
  },

  saveBudget(categoryId: number, amount: number) {
    useLocal.setState((s) => {
      const existing = s.budgets.find((b) => b.categoryId === categoryId);
      return {
        budgets: existing
          ? s.budgets.map((b) =>
              b.categoryId === categoryId ? { ...b, amount } : b,
            )
          : [...s.budgets, { id: nextId(), categoryId, amount }],
      };
    });
  },

  deleteBudget(id: number) {
    useLocal.setState((s) => ({
      budgets: s.budgets.filter((b) => b.id !== id),
    }));
  },

  saveOverallBudget(amount: number | null) {
    useLocal.setState({ monthlyBudget: amount });
  },
};

/** Archive / restore / make default / delete, same rules as the API. */
function lifecycle(
  table: "accounts" | "books",
  id: number,
  action: "archive" | "restore" | "default" | "delete",
  uses: (t: LocalTxn) => boolean,
) {
  const rows = get()[table] as (LocalAccount | LocalBook)[];
  const row = rows.find((r) => r.id === id);
  if (!row) return;
  const label = table === "accounts" ? "payment method" : "book";
  const at = now();
  let next = rows;
  if (action === "delete") {
    if (get().txns.some(uses))
      refuse(`This ${label} has entries. Archive it instead.`);
    if (row.defaultSince) refuse(`Make another ${label} the default first.`);
    next = rows.filter((r) => r.id !== id);
  } else if (action === "archive") {
    if (row.defaultSince) refuse(`Make another ${label} the default first.`);
    next = rows.map((r) =>
      r.id === id ? { ...r, status: "archived", archivedAt: at } : r,
    );
  } else if (action === "restore") {
    next = rows.map((r) =>
      r.id === id ? { ...r, status: "active", archivedAt: null } : r,
    );
  } else {
    next = rows.map((r) => ({
      ...r,
      defaultSince: r.id === id ? at : null,
      ...(r.id === id ? { status: "active" as const, archivedAt: null } : {}),
    }));
  }
  useLocal.setState({ [table]: next } as Partial<Data>);
}
