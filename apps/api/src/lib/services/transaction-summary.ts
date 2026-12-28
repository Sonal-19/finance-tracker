import { db } from "$/db";
import {
  accountsTable,
  categoriesTable,
  transactionsTable as T,
} from "$/db/schema";
import { AppError } from "$/lib/errors";
import { amountOf } from "$/lib/utils/money";
import { TOTALS_SCOPE } from "$/lib/utils/totals-scope";
import type { TxnSummaryQuery } from "$/lib/validations/transaction-validations";
import { desc, eq, sql } from "drizzle-orm";

import {
  aggregate,
  count,
  dayKey,
  expense,
  filtersOf,
  income,
  txnWhere,
} from "./transaction-queries";

export async function summarize(
  userId: number,
  { prevFrom, prevTo, ...query }: TxnSummaryQuery,
) {
  if ((prevFrom === undefined) !== (prevTo === undefined))
    throw new AppError(400, "Send both prevFrom and prevTo, or neither");
  const f = filtersOf(query);
  const where = txnWhere(userId, f);
  const total = sql<string>`sum(${T.amount})`;
  const [[totals], days, categories, accounts, prev] = await Promise.all([
    aggregate(f, { count, income, expense }).where(where),
    aggregate(f, { date: dayKey, income, expense })
      .where(where)
      .groupBy(T.date)
      .orderBy(T.date),
    db
      .select({
        id: categoriesTable.id,
        name: categoriesTable.name,
        icon: categoriesTable.icon,
        color: categoriesTable.color,
        type: T.type,
        total,
        count,
      })
      .from(T)
      .innerJoin(categoriesTable, eq(categoriesTable.id, T.categoryId))
      .where(where)
      .groupBy(categoriesTable.id, T.type)
      .orderBy(desc(total), categoriesTable.id),
    aggregate(f, {
      id: sql<number>`${accountsTable.id}`,
      name: sql<string>`${accountsTable.name}`,
      income,
      expense,
    })
      .innerJoin(accountsTable, eq(accountsTable.id, T.accountId))
      .where(where)
      .groupBy(accountsTable.id)
      .orderBy(accountsTable.id),
    prevFrom && prevTo
      ? aggregate(f, { income, expense }).where(
          txnWhere(userId, { ...f, from: prevFrom, to: prevTo }),
        )
      : null,
  ]);
  return {
    scope: TOTALS_SCOPE,
    totals: {
      count: totals?.count ?? 0,
      income: amountOf(totals?.income),
      expense: amountOf(totals?.expense),
    },
    previous: prev?.[0]
      ? {
          income: amountOf(prev[0].income),
          expense: amountOf(prev[0].expense),
        }
      : null,
    days: days.map((d) => ({
      date: d.date,
      income: amountOf(d.income),
      expense: amountOf(d.expense),
    })),
    categories: categories.map((c) => ({ ...c, total: amountOf(c.total) })),
    accounts: accounts.map((a) => ({
      ...a,
      income: amountOf(a.income),
      expense: amountOf(a.expense),
    })),
  };
}
