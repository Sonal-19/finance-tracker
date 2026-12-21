import { type QueryKey, useQueryClient } from "@tanstack/react-query";

import { invalidate, qk } from "@/lib/query-keys";

/** What a ledger change (category, recurring entry…) can move. */
export const LEDGER_VIEWS: readonly QueryKey[] = [
  qk.transactions.all,
  qk.reports.all,
  qk.budgets.all,
  qk.categories.all,
  qk.recurring.all,
  qk.accounts.all,
  qk.events.all,
  qk.books.all,
];

/** Refreshes `keys` (prefixes), every ledger view when left out. */
export function useInvalidate() {
  const qc = useQueryClient();
  return (keys: readonly QueryKey[] = LEDGER_VIEWS) => invalidate(qc, keys);
}
