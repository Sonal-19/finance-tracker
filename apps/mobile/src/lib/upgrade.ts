import { api, call } from "./api";
import { type LocalTxn, useLocal, wipeLocal } from "./local";

/**
 * Moving what was kept on the device (account-free mode) into the account
 * the user just made or signed in to. Safe to run again after a failure:
 * categories, payment methods and books are matched by name (so ones made
 * by an earlier try are reused), every transaction carries its `clientId`
 * (the API returns the saved row instead of adding it twice), and budgets
 * are upserts. The device copy is wiped only when everything went through.
 */

/** Something worth moving: an entry, a budget, or a custom list item. */
export function hasLocalData() {
  const s = useLocal.getState();
  return (
    s.txns.length > 0 ||
    s.budgets.length > 0 ||
    s.monthlyBudget !== null ||
    s.categories.some((c) => c.origin === "custom")
  );
}

export const localEntryCount = () => useLocal.getState().txns.length;

const same = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

export async function moveLocalIntoAccount(
  onProgress?: (done: number, total: number) => void,
) {
  const s = useLocal.getState();
  const usedCats = new Set([
    ...s.txns.map((t) => t.categoryId),
    ...s.budgets.map((b) => b.categoryId),
  ]);
  const usedAccounts = new Set(s.txns.map((t) => t.accountId));
  const usedBooks = new Set(s.txns.map((t) => t.bookId));

  // Categories: theirs by name and type, else a new one (only if it's used
  // or was made by the user).
  const cats = new Map<number, number>();
  const serverCats = (await call(api.categories.get())) ?? [];
  for (const c of s.categories) {
    const match = serverCats.find(
      (x) => x.type === c.type && same(x.name, c.name),
    );
    if (match) cats.set(c.id, match.id);
    else if (usedCats.has(c.id) || c.origin === "custom") {
      const row = await call(
        api.categories.post({
          type: c.type,
          name: c.name,
          icon: c.icon,
          color: c.color,
        }),
      );
      if (row) cats.set(c.id, row.id);
    }
  }

  // Payment methods: by name, else new when it has entries or a balance.
  const accounts = new Map<number, number>();
  const serverAccounts = (await call(api.accounts.get()))?.accounts ?? [];
  for (const a of s.accounts) {
    const match = serverAccounts.find((x) => same(x.name, a.name));
    if (match) accounts.set(a.id, match.id);
    else if (usedAccounts.has(a.id) || a.openingBalance !== 0) {
      const row = await call(
        api.accounts.post({
          name: a.name,
          type: a.type,
          icon: a.icon,
          color: a.color,
          openingBalance: a.openingBalance,
        }),
      );
      if (row) accounts.set(a.id, row.id);
    }
  }

  // Books: by name, else new when it has entries.
  const books = new Map<number, number>();
  const serverBooks = (await call(api.books.get())) ?? [];
  for (const b of s.books) {
    const match = serverBooks.find((x) => same(x.name, b.name));
    if (match) books.set(b.id, match.id);
    else if (usedBooks.has(b.id)) {
      const row = await call(
        api.books.post({
          name: b.name,
          icon: b.icon,
          color: b.color,
          note: b.note,
          totals: b.totals,
        }),
      );
      if (row) books.set(b.id, row.id);
    }
  }

  // Entries, a few at a time, oldest first.
  const txns = [...s.txns].sort((a, b) =>
    a.date === b.date ? a.id - b.id : a.date < b.date ? -1 : 1,
  );
  const total = txns.length;
  let done = 0;
  onProgress?.(0, total);
  const send = (t: LocalTxn) =>
    call(
      api.transactions.post({
        type: t.type,
        amount: t.amount,
        categoryId: cats.get(t.categoryId) ?? 0,
        // Unmatched → the account's default (the API picks it when omitted).
        accountId: accounts.get(t.accountId),
        bookId: books.get(t.bookId),
        date: t.date,
        note: t.note,
        clientId: t.clientId,
      }),
    ).then(() => onProgress?.(++done, total));
  for (let i = 0; i < txns.length; i += 4)
    await Promise.all(txns.slice(i, i + 4).map(send));

  for (const b of s.budgets) {
    const categoryId = cats.get(b.categoryId);
    if (categoryId)
      await call(api.budgets.put({ categoryId, amount: b.amount }));
  }
  if (s.monthlyBudget !== null)
    await call(api.profile.patch({ monthlyBudget: s.monthlyBudget }));

  wipeLocal();
  return total;
}
