import { db } from "$/db";
import { p } from "$/db/prepared";
import {
  accountsTable,
  agentsTable,
  attachmentsTable,
  booksTable,
  categoriesTable,
  eventsTable,
  transactionsTable as T,
} from "$/db/schema";
import { amountOf } from "$/lib/utils/money";
import type {
  ListTxnQuery,
  TxnFilterQuery,
} from "$/lib/validations/transaction-validations";
import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lte,
  type SQL,
  sql,
} from "drizzle-orm";

export type TxnFilters = Omit<TxnFilterQuery, "categoryIds"> & {
  categoryIds?: number[];
};

export const filtersOf = ({
  categoryIds,
  ...q
}: TxnFilterQuery): TxnFilters => ({
  ...q,
  categoryIds: categoryIds
    ?.split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0),
});

export function txnWhere(userId: number, f: TxnFilters) {
  const conds: SQL[] = [eq(T.userId, userId)];
  if (f.type) conds.push(eq(T.type, f.type));
  if (f.categoryIds?.length) conds.push(inArray(T.categoryId, f.categoryIds));
  if (f.accountId) conds.push(eq(T.accountId, f.accountId));
  if (f.agentId) conds.push(eq(T.agentId, f.agentId));
  if (f.bookId) conds.push(eq(T.bookId, f.bookId));
  if (f.eventId !== undefined)
    conds.push(f.eventId === 0 ? isNull(T.eventId) : eq(T.eventId, f.eventId));
  if (f.from) conds.push(gte(T.date, f.from));
  if (f.to) conds.push(lte(T.date, f.to));
  if (f.minAmount !== undefined) conds.push(gte(T.amount, f.minAmount));
  if (f.maxAmount !== undefined) conds.push(lte(T.amount, f.maxAmount));
  if (f.q?.trim()) {
    const like = `%${f.q.trim().replace(/[%_]/g, "\\$&")}%`;
    conds.push(
      sql`(${ilike(T.note, like)} or ${ilike(categoriesTable.name, like)})`,
    );
  }
  return and(...conds)!;
}

const txnColumns = {
  id: T.id,
  type: T.type,
  amount: T.amount,
  date: T.date,
  note: T.note,
  originalAmount: T.originalAmount,
  originalCurrency: T.originalCurrency,
  fxRate: T.fxRate,
  recurringId: T.recurringId,
  splitId: T.splitId,
  sharedSplitId: T.sharedSplitId,
  createdAt: T.createdAt,
  updatedAt: T.updatedAt,
  clientId: T.clientId,
  attachmentCount: sql<number>`(select count(*) from ${attachmentsTable} where ${attachmentsTable.transactionId} = ${T.id})::int`,
  category: {
    id: categoriesTable.id,
    name: categoriesTable.name,
    icon: categoriesTable.icon,
    color: categoriesTable.color,
  },
  account: {
    id: accountsTable.id,
    name: accountsTable.name,
    icon: accountsTable.icon,
    color: accountsTable.color,
  },
  book: {
    id: booksTable.id,
    name: booksTable.name,
    icon: booksTable.icon,
    color: booksTable.color,
    totals: booksTable.totals,
  },
  event: {
    id: eventsTable.id,
    name: eventsTable.name,
    icon: eventsTable.icon,
    color: eventsTable.color,
  },
  agent: { id: agentsTable.id, kind: agentsTable.kind, name: agentsTable.name },
};

export const orderOf = (sort: ListTxnQuery["sort"]) =>
  sort === "oldest"
    ? [asc(T.date), asc(T.id)]
    : sort === "largest"
      ? [desc(T.amount), desc(T.id)]
      : sort === "smallest"
        ? [asc(T.amount), desc(T.id)]
        : [desc(T.date), desc(T.id)];

export const selectTxns = () =>
  db
    .select(txnColumns)
    .from(T)
    .innerJoin(categoriesTable, eq(categoriesTable.id, T.categoryId))
    .innerJoin(accountsTable, eq(accountsTable.id, T.accountId))
    .innerJoin(booksTable, eq(booksTable.id, T.bookId))
    .leftJoin(eventsTable, eq(eventsTable.id, T.eventId))
    .leftJoin(agentsTable, eq(agentsTable.id, T.agentId));

export const getQuery = selectTxns()
  .where(and(eq(T.userId, p("userId")), eq(T.id, p("id"))))
  .limit(1)
  .prepare("txn_get");

export const byClientIdQuery = db.query.transactionsTable
  .findFirst({
    where: { userId: p("userId"), clientId: p("clientId") },
    columns: { id: true },
  })
  .prepare("txn_by_client_id");

export function aggregate<C extends Record<string, SQL>>(
  f: TxnFilters,
  columns: C,
) {
  const q = db.select(columns).from(T).$dynamic();
  return f.q?.trim()
    ? q.innerJoin(categoriesTable, eq(categoriesTable.id, T.categoryId))
    : q;
}

type TxnRow = Awaited<ReturnType<typeof getQuery.execute>>[number];

export const serialize = (r: TxnRow) => ({
  ...r,
  amount: amountOf(r.amount),
  originalAmount: r.originalAmount === null ? null : amountOf(r.originalAmount),
});

export const income = sql<string>`coalesce(sum(${T.amount}) filter (where ${T.type} = 'credit'), 0)`;

export const expense = sql<string>`coalesce(sum(${T.amount}) filter (where ${T.type} = 'debit'), 0)`;

export const TOTALS_SCOPE =
  "Every book, every payment method that matches the filters. Reports count only books marked included.";

export const count = sql<number>`count(*)::int`;

export const dayKey = sql<string>`to_char(${T.date}, 'YYYY-MM-DD')`;
