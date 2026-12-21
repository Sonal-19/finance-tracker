import { t } from "elysia";

import { tMonth } from "./_common";

export const ListBudgetsQuerySchema = t.Object({
  month: t.Optional(tMonth),
  /** Spending in one book (default: books that count in totals). */
  bookId: t.Optional(t.Numeric({ minimum: 1 })),
});
export const SaveBudgetSchema = t.Object({
  categoryId: t.Integer({ minimum: 1 }),
  amount: t.Integer({ exclusiveMinimum: 0 }),
});

export type ListBudgetsQuery = typeof ListBudgetsQuerySchema.static;
export type SaveBudget = typeof SaveBudgetSchema.static;
