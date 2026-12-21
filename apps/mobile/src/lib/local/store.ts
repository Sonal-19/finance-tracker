import {
  DEFAULT_ACCOUNTS,
  DEFAULT_BOOK,
  DEFAULT_CATEGORIES,
} from "$/lib/utils/defaults";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { AccountType } from "../icons";
import { kv } from "../kv";

/**
 * The account-free mode: everything lives on this phone, in the kv store, and
 * nothing is sent anywhere. The hooks in `queries.ts` / `manage.ts` answer
 * from here instead of the API, in exactly the API's shapes (`localApi`
 * below), so every screen works the same. Signing up or in later moves it
 * all into the account (`lib/upgrade.ts`).
 *
 * Same rules as the server: amounts in paise, dates `yyyy-MM-dd` in
 * Asia/Kolkata, the default payment method and book when none is picked,
 * and only `included` books count in totals and budgets.
 */

export type Timestamp = string;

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

export type Data = {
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

export const empty = (): Data => ({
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
      storage: createJSONStorage(() => kv),
      partialize: ({ hydrated: _h, ...data }) =>
        data as Data & { hydrated: boolean },
      onRehydrateStorage: () => () => useLocal.setState({ hydrated: true }),
    },
  ),
);

export const get = () => useLocal.getState();
export const now = () => new Date().toISOString();

/** Waits for the kv store to be read, so nothing is answered from an empty store. */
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

export const pad = (n: number) => String(n).padStart(2, "0");
export function monthRange(anchor: string) {
  const [y, m] = anchor.split("-").map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(last)}` };
}
export function addDays(s: string, n: number) {
  const d = new Date(`${s}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const daysBetween = (a: string, b: string) =>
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
    DEFAULT_CATEGORIES[type].map((c): LocalCategory => ({
      ...c,
      id: ++seq,
      type,
      origin: "system",
    })),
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

export const nextId = () => {
  const id = get().seq + 1;
  useLocal.setState({ seq: id });
  return id;
};

/* ── reads, in the API's shapes ──────────────────────────────────────── */

export const byDefault = <
  T extends { defaultSince: string | null; id: number },
>(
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
