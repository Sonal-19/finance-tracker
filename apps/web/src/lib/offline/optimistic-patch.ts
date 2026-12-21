import { byDateDesc, type DayTotal } from "$/lib/utils/day-totals";
import type { QueryKey } from "@tanstack/react-query";

import type { Account, Transfer } from "@/hooks/use-accounts";
import type { Txn, TxnSummary } from "@/hooks/use-transactions";
import { qk } from "@/lib/query-keys";

// Pure functions that put a local change into the cached server responses,
// so lists, totals and balances update the moment the user saves. The same
// functions replay still-pending changes on top of fresh server data
// (`overlayPending`), so a refetch never hides work that hasn't synced yet.

export type AccountsData = {
  accounts: Account[];
  total: number;
  assets: number;
  liabilities: number;
};

export type TxnPage = {
  items: Txn[];
  hasMore: boolean;
  totals: { count: number; income: number; expense: number };
  dayTotals: DayTotal[];
};

export type Infinite<T> = { pages: T[]; pageParams: unknown[] };

export type Filters = Record<string, unknown> | undefined;

/* --------------------------- transactions --------------------------- */

/** Client copy of the server's `txnWhere` for one row. */
function matches(t: Txn, f: Filters) {
  if (!f) return true;
  if (f.type && t.type !== f.type) return false;
  if (f.categoryIds) {
    const ids = String(f.categoryIds).split(",").map(Number);
    if (!ids.includes(t.category.id)) return false;
  }
  if (f.accountId && t.account.id !== Number(f.accountId)) return false;
  if (f.bookId && t.book.id !== Number(f.bookId)) return false;
  if (f.eventId !== undefined && f.eventId !== null) {
    const e = Number(f.eventId);
    if (e === 0 ? t.event !== null : t.event?.id !== e) return false;
  }
  const day = String(t.date).slice(0, 10);
  if (f.from && day < String(f.from)) return false;
  if (f.to && day > String(f.to)) return false;
  if (f.minAmount !== undefined && t.amount < Number(f.minAmount)) return false;
  if (f.maxAmount !== undefined && t.amount > Number(f.maxAmount)) return false;
  if (typeof f.q === "string" && f.q.trim()) {
    const q = f.q.trim().toLowerCase();
    if (
      !(t.note ?? "").toLowerCase().includes(q) &&
      !t.category.name.toLowerCase().includes(q)
    )
      return false;
  }
  return true;
}

const sides = (t: Txn | null, sign: number) =>
  t
    ? {
        income: t.type === "credit" ? sign * t.amount : 0,
        expense: t.type === "debit" ? sign * t.amount : 0,
      }
    : { income: 0, expense: 0 };

/** Newest first; rows made offline (negative ids) lead their day. */
function before(a: Txn, b: Txn) {
  const da = String(a.date).slice(0, 10);
  const db = String(b.date).slice(0, 10);
  if (da !== db) return da > db;
  const ia = a.id < 0 ? Number.MAX_SAFE_INTEGER - a.id : a.id;
  const ib = b.id < 0 ? Number.MAX_SAFE_INTEGER - b.id : b.id;
  return ia > ib;
}

function addDay(
  days: DayTotal[],
  t: Txn | null,
  sign: number,
  onlyExisting: boolean,
) {
  if (!t) return days;
  const date = String(t.date).slice(0, 10);
  const d = days.find((x) => x.date === date);
  if (onlyExisting && !d) return days;
  const s = sides(t, sign);
  const next = {
    date,
    income: (d?.income ?? 0) + s.income,
    expense: (d?.expense ?? 0) + s.expense,
  };
  return [...days.filter((x) => x.date !== date), next].sort(byDateDesc);
}

/** Moves one row from `prev` to `next` inside one page of a list (either
 * may be null for a create or delete). `first` = it's the list's first page,
 * `last` = nothing is loaded after it. */
export function patchPage(
  page: TxnPage,
  f: Filters,
  prev: Txn | null,
  next: Txn | null,
  where: { first: boolean; last: boolean },
): TxnPage {
  const was = prev && matches(prev, f) ? prev : null;
  const now = next && matches(next, f) ? next : null;
  const id = prev?.id ?? next?.id;
  let items = page.items.filter((i) => i.id !== id);
  const removed = items.length !== page.items.length;
  let dayTotals = page.dayTotals;
  if (removed && was) dayTotals = addDay(dayTotals, was, -1, true);
  if (now) {
    const lastItem = items.at(-1);
    // Only place it when it belongs inside the loaded range of this page.
    const fits =
      (where.first || removed) &&
      (where.last || !page.hasMore || !lastItem || before(now, lastItem));
    if (fits) {
      const i = items.findIndex((x) => before(now, x));
      items =
        i === -1
          ? [...items, now]
          : [...items.slice(0, i), now, ...items.slice(i)];
      dayTotals = addDay(dayTotals, now, 1, false);
    }
  }
  const a = sides(was, -1);
  const b = sides(now, 1);
  return {
    ...page,
    items,
    dayTotals,
    totals: {
      count: page.totals.count - (was ? 1 : 0) + (now ? 1 : 0),
      income: page.totals.income + a.income + b.income,
      expense: page.totals.expense + a.expense + b.expense,
    },
  };
}

export function patchSummary(
  s: TxnSummary,
  f: Filters,
  prev: Txn | null,
  next: Txn | null,
): TxnSummary {
  let out = s;
  for (const [t, sign] of [
    [prev && matches(prev, f) ? prev : null, -1],
    [next && matches(next, f) ? next : null, 1],
  ] as const) {
    if (!t) continue;
    const v = sides(t, sign);
    const day = String(t.date).slice(0, 10);
    const days = out.days.some((d) => d.date === day)
      ? out.days.map((d) =>
          d.date === day
            ? {
                ...d,
                income: d.income + v.income,
                expense: d.expense + v.expense,
              }
            : d,
        )
      : [...out.days, { date: day, income: v.income, expense: v.expense }].sort(
          (x, y) => x.date.localeCompare(y.date),
        );
    const has = out.categories.some(
      (c) => c.id === t.category.id && c.type === t.type,
    );
    const categories = (
      has
        ? out.categories.map((c) =>
            c.id === t.category.id && c.type === t.type
              ? {
                  ...c,
                  total: c.total + sign * t.amount,
                  count: c.count + sign,
                }
              : c,
          )
        : [
            ...out.categories,
            { ...t.category, type: t.type, total: t.amount, count: 1 },
          ]
    )
      .filter((c) => c.count > 0)
      .sort((x, y) => y.total - x.total);
    out = {
      ...out,
      totals: {
        count: out.totals.count + sign,
        income: out.totals.income + v.income,
        expense: out.totals.expense + v.expense,
      },
      days,
      categories,
    };
  }
  return out;
}

function patchAccountBalances(
  data: AccountsData,
  deltas: Map<number, number>,
): AccountsData {
  if (![...deltas.values()].some(Boolean)) return data;
  const accounts = data.accounts.map((a) =>
    deltas.get(a.id)
      ? { ...a, balance: a.balance + (deltas.get(a.id) ?? 0) }
      : a,
  );
  const active = accounts.filter((a) => a.status === "active");
  return {
    ...data,
    accounts,
    total: active.reduce((s, a) => s + a.balance, 0),
    assets: active
      .filter((a) => a.balance > 0)
      .reduce((s, a) => s + a.balance, 0),
    liabilities: -active
      .filter((a) => a.balance < 0)
      .reduce((s, a) => s + a.balance, 0),
  };
}

export function txnBalanceDeltas(prev: Txn | null, next: Txn | null) {
  const d = new Map<number, number>();
  const add = (t: Txn | null, sign: number) => {
    if (!t) return;
    const v = t.type === "credit" ? t.amount : -t.amount;
    d.set(t.account.id, (d.get(t.account.id) ?? 0) + sign * v);
  };
  add(prev, -1);
  add(next, 1);
  return d;
}

export function transferBalanceDeltas(
  prev: Transfer | null,
  next: Transfer | null,
) {
  const d = new Map<number, number>();
  const add = (t: Transfer | null, sign: number) => {
    if (!t) return;
    d.set(t.from.id, (d.get(t.from.id) ?? 0) - sign * t.amount);
    d.set(t.to.id, (d.get(t.to.id) ?? 0) + sign * t.amount);
  };
  add(prev, -1);
  add(next, 1);
  return d;
}

export function patchBalancesQuery(
  key: QueryKey,
  data: unknown,
  deltas: Map<number, number>,
) {
  if (key[0] !== qk.accounts.all[0]) return data;
  if (key.length === 1)
    return patchAccountBalances(data as AccountsData, deltas);
  // One account's page: ["accounts", id]
  if (typeof key[1] === "number") {
    const a = data as Account;
    const d = deltas.get(a.id);
    return d ? { ...a, balance: a.balance + d } : data;
  }
  return data;
}
