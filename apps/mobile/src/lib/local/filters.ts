import { byDefault, get, type LocalTxn } from "./store";

export const counted = (bookId?: number) => {
  if (bookId) return get().txns.filter((t) => t.bookId === bookId);
  const included = new Set(
    get()
      .books.filter((b) => b.totals === "included")
      .map((b) => b.id),
  );
  return get().txns.filter((t) => included.has(t.bookId));
};

export type LocalTxnFilters = {
  type?: "credit" | "debit";
  bookId?: number;
  accountId?: number;
  categoryIds?: string;
  from?: string;
  to?: string;
  q?: string;
};

export function filterTxns(f: LocalTxnFilters) {
  const s = get();
  const cats = f.categoryIds
    ? new Set(f.categoryIds.split(",").map(Number))
    : null;
  const q = f.q?.trim().toLowerCase();
  return s.txns.filter((t) => {
    if (f.type && t.type !== f.type) return false;
    if (f.bookId && t.bookId !== f.bookId) return false;
    if (f.accountId && t.accountId !== f.accountId) return false;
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

export const newestFirst = (a: LocalTxn, b: LocalTxn) =>
  a.date === b.date ? b.id - a.id : a.date < b.date ? 1 : -1;

export function txnView(t: LocalTxn) {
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
    agent: null,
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

export const sums = (rows: LocalTxn[]) => {
  let income = 0;
  let expense = 0;
  for (const t of rows)
    if (t.type === "credit") income += t.amount;
    else expense += t.amount;
  return { income, expense };
};

export function categoryTotals(rows: LocalTxn[]) {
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

export function accountBalances() {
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
