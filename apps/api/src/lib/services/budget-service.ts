import { db } from "$/db";
import { clientColumns, p } from "$/db/prepared";
import {
  budgetsTable as BU,
  categoriesTable as C,
  transactionsTable as T,
} from "$/db/schema";
import { AppError } from "$/lib/errors";
import { amountOf } from "$/lib/utils/money";
import { rangeFor, today } from "$/lib/utils/period";
import type {
  ListBudgetsQuery,
  SaveBudget,
} from "$/lib/validations/budget-validations";
import { and, eq, gte, lte, sql } from "drizzle-orm";

import { bookService } from "./book-service";

const spentBy = (bookId?: ReturnType<typeof p>) =>
  db
    .select({ categoryId: T.categoryId, spent: sql<string>`sum(${T.amount})` })
    .from(T)
    .where(
      and(
        eq(T.userId, p("userId")),
        eq(T.type, "debit"),
        gte(T.date, p("from")),
        lte(T.date, p("to")),
        bookService.countedCond(p("userId"), bookId),
      ),
    )
    .groupBy(T.categoryId);

const spentQuery = spentBy().prepare("budget_spent");
const spentInBookQuery = spentBy(p("bookId")).prepare("budget_spent_in_book");

const budgetsQuery = db
  .select({
    id: BU.id,
    amount: BU.amount,
    category: { id: C.id, name: C.name, icon: C.icon, color: C.color },
  })
  .from(BU)
  .innerJoin(C, eq(C.id, BU.categoryId))
  .where(eq(BU.userId, p("userId")))
  .orderBy(C.name)
  .prepare("budget_list");

const categoryQuery = db.query.categoriesTable
  .findFirst({
    where: { id: p("id"), userId: p("userId") },
    columns: { id: true, type: true },
  })
  .prepare("budget_category");

class BudgetService {
  /** Each budget with what was spent in its category this month, plus the overall budget. */
  async month(
    userId: number,
    monthlyBudget: number | null,
    { month = today().slice(0, 7), bookId }: ListBudgetsQuery,
  ) {
    const range = rangeFor("month", `${month}-01`);
    const [spentRows, rows] = await Promise.all([
      bookId
        ? spentInBookQuery.execute({ userId, bookId, ...range })
        : spentQuery.execute({ userId, ...range }),
      budgetsQuery.execute({ userId }),
    ]);
    const spent = new Map(
      spentRows.map((s) => [s.categoryId, amountOf(s.spent)]),
    );
    let totalSpent = 0;
    for (const v of spent.values()) totalSpent += v;
    return {
      month,
      range,
      overall: { budget: monthlyBudget, spent: totalSpent },
      categories: rows.map((b) => ({
        ...b,
        spent: spent.get(b.category.id) ?? 0,
      })),
    };
  }

  /** Creates or replaces the budget of an expense category. */
  async save(userId: number, { categoryId, amount }: SaveBudget) {
    const cat = await categoryQuery.execute({ id: categoryId, userId });
    if (!cat) throw new AppError(404, "Category not found");
    if (cat.type !== "debit")
      throw new AppError(400, "Budgets apply to expense categories only");
    const [row] = await db
      .insert(BU)
      .values({ userId, categoryId, amount })
      .onConflictDoUpdate({
        target: [BU.userId, BU.categoryId],
        set: { amount },
      })
      .returning(clientColumns(BU));
    return row!;
  }

  async remove(userId: number, id: number) {
    const [row] = await db
      .delete(BU)
      .where(and(eq(BU.id, id), eq(BU.userId, userId)))
      .returning({ id: BU.id });
    if (!row) throw new AppError(404, "Budget not found");
  }
}

export const budgetService = new BudgetService();
