import type { QueryClient, QueryKey } from "@tanstack/react-query";

/*
 * Every TanStack Query key the app uses, one factory per module. Hooks
 * (hooks/use-<module>.ts), the offline layer and anything that invalidates
 * reach keys through here, never as hand-written arrays, so a key can't
 * drift between the query that fills it and the code that refreshes it.
 * Each module's `all` is the prefix that invalidates everything under it.
 * React-free, so lib/ code can use it. Chat keeps its own (lib/chat/
 * chat-api.ts) because chat must stay out of the main bundle.
 */
export const qk = {
  auth: {
    all: ["auth"] as const,
    me: ["auth", "me"] as const,
    config: ["auth", "config"] as const,
  },
  usernameAvailable: (name: string) => ["username-available", name] as const,
  usernameAvailableAll: ["username-available"] as const,
  profile: {
    all: ["profile"] as const,
    config: ["profile", "config"] as const,
    blocks: ["profile", "blocks"] as const,
  },
  passkeys: { all: ["passkeys"] as const },
  social: { all: ["social"] as const },
  categories: { all: ["categories"] as const },
  transactions: {
    all: ["transactions"] as const,
    list: (filters: object) => ["transactions", filters] as const,
    page: (filters: object, page: number) =>
      ["transactions", "page", filters, page] as const,
    summary: (filters: object, previous?: object) =>
      ["transactions", "summary", filters, previous] as const,
  },
  attachments: {
    all: ["attachments"] as const,
    of: (transactionId?: number) => ["attachments", transactionId] as const,
  },
  fx: {
    all: ["fx"] as const,
    currency: (currency: string) => ["fx", currency] as const,
    rate: (currency: string, date: string) => ["fx", currency, date] as const,
  },
  reports: {
    all: ["reports"] as const,
    summary: (q: object) => ["reports", "summary", q] as const,
    calendar: (month: string, accountId?: number, bookId?: number) =>
      ["reports", "calendar", month, accountId, bookId] as const,
    balance: ["reports", "balance"] as const,
  },
  budgets: {
    all: ["budgets"] as const,
    month: (month?: string, bookId?: number) =>
      ["budgets", month ?? "current", bookId] as const,
  },
  recurring: {
    all: ["recurring"] as const,
    shared: ["recurring", "shared"] as const,
  },
  goals: { all: ["goals"] as const },
  accounts: {
    all: ["accounts"] as const,
    detail: (id: number) => ["accounts", id] as const,
    transfersAll: ["accounts", "transfers"] as const,
    transfers: (accountId?: number) =>
      ["accounts", "transfers", accountId ?? "all"] as const,
  },
  events: {
    all: ["events"] as const,
    detail: (id: number) => ["events", id] as const,
  },
  books: {
    all: ["books"] as const,
    detail: (id: number) => ["books", id] as const,
  },
  people: {
    all: ["people"] as const,
    detail: (id: number) => ["people", id] as const,
  },
  splitGroups: {
    all: ["split-groups"] as const,
    detail: (id: number) => ["split-groups", id] as const,
  },
  splits: {
    all: ["splits"] as const,
    list: ["splits", "list"] as const,
    detail: (id: number | null) => ["splits", id] as const,
    summary: ["splits", "summary"] as const,
    shared: ["splits", "shared"] as const,
  },
  settlements: {
    all: ["settlements"] as const,
    pending: ["settlements", "pending"] as const,
  },
  shares: {
    all: ["shares"] as const,
    claims: (bookId: number) => ["shares", "claims", bookId] as const,
    public: (token: string) => ["public-share", token] as const,
  },
  personShares: {
    all: ["person-shares"] as const,
    of: (personId?: number) => ["person-shares", personId] as const,
    claims: (personId: number) =>
      ["person-shares", "claims", personId] as const,
    public: (token: string) => ["public-person-share", token] as const,
  },
  reminders: {
    all: ["reminders"] as const,
    upcoming: ["reminders", "upcoming"] as const,
    inbox: ["notifications"] as const,
  },
  receipts: { config: ["receipts", "config"] as const },
  push: { config: ["push-config"] as const },
  admin: {
    all: ["admin"] as const,
    me: ["admin", "me"] as const,
    overview: ["admin", "overview"] as const,
    users: (q: string, page: number, filter: string) =>
      ["admin", "users", q, page, filter] as const,
    user: (id: number) => ["admin", "user", id] as const,
    sessions: (q: string, page: number) =>
      ["admin", "sessions", q, page] as const,
    activity: (page: number) => ["admin", "activity", page] as const,
    systemConfig: ["admin", "system-config"] as const,
  },
  /** Chat's own keys live in lib/chat; this prefix refreshes all of them. */
  chat: { all: ["chat"] as const, room: ["chat", "room"] as const },
} as const;

/** Every view a money change can move (totals, balances, lists). Writes
 * through the outbox refresh these once they reach the server. */
export const MONEY_VIEWS: readonly QueryKey[] = [
  qk.transactions.all,
  qk.reports.all,
  qk.budgets.all,
  qk.accounts.all,
  qk.events.all,
  qk.books.all,
  qk.splits.all,
  qk.settlements.all,
  qk.people.all,
  qk.splitGroups.all,
  qk.categories.all,
  qk.recurring.all,
];

/** Invalidates each key (a prefix: everything under it). */
export const invalidate = (qc: QueryClient, keys: readonly QueryKey[]) =>
  Promise.all(keys.map((queryKey) => qc.invalidateQueries({ queryKey })));
