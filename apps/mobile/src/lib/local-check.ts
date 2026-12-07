/**
 * Compile-time only: the on-device answers (`lib/local.ts`) must have the
 * same shape as the API's, so screens can't tell them apart. Dates are
 * strings on the wire (Eden `parseDate: false`), hence `Wire`.
 * `me` is left out on purpose: a guest has no email, username, etc.
 */
/* eslint-disable @typescript-eslint/no-unused-vars -- the fetchers below
   are never called: they exist only for their return types. */
import { api, call } from "./api";
import type { localApi } from "./local";

type Wire<T> = T extends Date
  ? string
  : T extends (infer U)[]
    ? Wire<U>[]
    : T extends object
      ? { [K in keyof T]: Wire<T[K]> }
      : T;
type Answer<F extends () => Promise<unknown>> = Wire<
  NonNullable<Awaited<ReturnType<F>>>
>;

const summary = () =>
  call(api.reports.summary.get({ query: { period: "month" } }));
const txns = () => call(api.transactions.get({ query: {} }));
const txnSummary = () => call(api.transactions.summary.get({ query: {} }));
const txn = () => call(api.transactions({ id: 1 }).get());
const balance = () => call(api.reports.balance.get());
const budgets = () => call(api.budgets.get({ query: {} }));
const categories = () => call(api.categories.get());
const accounts = () => call(api.accounts.get());
const books = () => call(api.books.get());

export type LocalShapesMatch = [
  ReturnType<typeof localApi.summary> extends Answer<typeof summary>
    ? true
    : never,
  ReturnType<typeof localApi.transactions> extends Answer<typeof txns>
    ? true
    : never,
  ReturnType<typeof localApi.txnList> extends Answer<typeof txns>
    ? true
    : never,
  ReturnType<typeof localApi.txnSummary> extends Answer<typeof txnSummary>
    ? true
    : never,
  NonNullable<ReturnType<typeof localApi.transaction>> extends Answer<
    typeof txn
  >
    ? true
    : never,
  ReturnType<typeof localApi.balance> extends Answer<typeof balance>
    ? true
    : never,
  ReturnType<typeof localApi.budgets> extends Answer<typeof budgets>
    ? true
    : never,
  ReturnType<typeof localApi.categories> extends Answer<typeof categories>
    ? true
    : never,
  ReturnType<typeof localApi.accounts> extends Answer<typeof accounts>
    ? true
    : never,
  ReturnType<typeof localApi.books> extends Answer<typeof books> ? true : never,
];

const ok: LocalShapesMatch = [
  true,
  true,
  true,
  true,
  true,
  true,
  true,
  true,
  true,
  true,
];
void ok;
