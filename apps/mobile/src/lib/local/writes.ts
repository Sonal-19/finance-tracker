import { uuid } from "expo";

import type { AccountType } from "../icons";
import {
  type Data,
  defaultAccountId,
  defaultBookId,
  get,
  type LocalAccount,
  type LocalBook,
  type LocalTxn,
  nextId,
  now,
  useLocal,
} from "./store";

/* Writes for account-free mode, with the server's rules (`local.ts`). */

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
    else {
      const newId = nextId();
      useLocal.setState((s) => ({
        categories: [
          ...s.categories,
          { ...rest, name, id: newId, origin: "custom" },
        ],
      }));
      return { id: newId };
    }
    return { id };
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
    const newId = id ?? nextId();
    if (!id)
      useLocal.setState((s) => ({
        accounts: [
          ...s.accounts,
          {
            ...rest,
            id: newId,
            status: "active",
            archivedAt: null,
            defaultSince: s.accounts.length ? null : now(),
            createdAt: now(),
          },
        ],
      }));
    return { id: newId };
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
    const newId = id ?? nextId();
    if (!id)
      useLocal.setState((s) => ({
        books: [
          ...s.books,
          {
            ...row,
            id: newId,
            status: "active",
            archivedAt: null,
            defaultSince: s.books.length ? null : now(),
            createdAt: now(),
          },
        ],
      }));
    return { id: newId };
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
