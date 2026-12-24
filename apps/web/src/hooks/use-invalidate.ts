import { type QueryKey, useQueryClient } from "@tanstack/react-query";

import { invalidate, qk } from "@/lib/query-keys";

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

export function useInvalidate() {
  const qc = useQueryClient();
  return (keys: readonly QueryKey[] = LEDGER_VIEWS) => invalidate(qc, keys);
}
