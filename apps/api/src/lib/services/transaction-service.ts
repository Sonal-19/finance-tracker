import { db } from "$/db";
import { p } from "$/db/prepared";
import {
  accountsTable,
  attachmentsTable,
  booksTable,
  categoriesTable,
  eventsTable,
  sharedSplitPrefsTable,
  transactionsTable as T,
} from "$/db/schema";
import { AppError, isUniqueViolation } from "$/lib/errors";
import { csvEscape } from "$/lib/utils";
import { byDateDesc } from "$/lib/utils/day-totals";
import { amountOf } from "$/lib/utils/money";
import { editVerdict, staleEdit } from "$/lib/utils/sync";
import type {
  CreateTxn,
  Currency,
  ListTxnQuery,
  TxnFilterQuery,
  TxnSummaryQuery,
  UpdateTxn,
} from "$/lib/validations/transaction-validations";
import {
  and,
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

import { accountService } from "./account-service";
import { attachmentService } from "./attachment-service";
import { bookService } from "./book-service";
import { categoryService } from "./category-service";
import { eventService } from "./event-service";
import { fxService } from "./fx-service";

const NOT_FOUND = "Transaction not found";

export type TxnFilters = Omit<TxnFilterQuery, "categoryIds"> & {
  categoryIds?: number[];
};

const filtersOf = ({ categoryIds, ...q }: TxnFilterQuery): TxnFilters => ({
  ...q,
  categoryIds: categoryIds
    ?.split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0),
});

/** Filters vary per request, so these queries are built per call (Bun still prepares each SQL text per connection). */
function txnWhere(userId: number, f: TxnFilters) {
  const conds: SQL[] = [eq(T.userId, userId)];
  if (f.type) conds.push(eq(T.type, f.type));
  if (f.categoryIds?.length) conds.push(inArray(T.categoryId, f.categoryIds));
  if (f.accountId) conds.push(eq(T.accountId, f.accountId));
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
  /** Bills/receipts kept with it (answered from `attachments_transaction_idx`). */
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
};

/** Transactions with their category, account, book and (optional) event. */
const selectTxns = () =>
  db
    .select(txnColumns)
    .from(T)
    .innerJoin(categoriesTable, eq(categoriesTable.id, T.categoryId))
    .innerJoin(accountsTable, eq(accountsTable.id, T.accountId))
    .innerJoin(booksTable, eq(booksTable.id, T.bookId))
    .leftJoin(eventsTable, eq(eventsTable.id, T.eventId));

const getQuery = selectTxns()
  .where(and(eq(T.userId, p("userId")), eq(T.id, p("id"))))
  .limit(1)
  .prepare("txn_get");

const byClientIdQuery = db.query.transactionsTable
  .findFirst({
    where: { userId: p("userId"), clientId: p("clientId") },
    columns: { id: true },
  })
  .prepare("txn_by_client_id");

const income = sql<string>`coalesce(sum(${T.amount}) filter (where ${T.type} = 'credit'), 0)`;
const expense = sql<string>`coalesce(sum(${T.amount}) filter (where ${T.type} = 'debit'), 0)`;
const count = sql<number>`count(*)::int`;
const dayKey = sql<string>`to_char(${T.date}, 'YYYY-MM-DD')`;

/** Aggregate over the filtered rows; only text search needs the category join. */
function aggregate<C extends Record<string, SQL>>(f: TxnFilters, columns: C) {
  const q = db.select(columns).from(T).$dynamic();
  return f.q?.trim()
    ? q.innerJoin(categoriesTable, eq(categoriesTable.id, T.categoryId))
    : q;
}

type TxnRow = Awaited<ReturnType<typeof getQuery.execute>>[number];
const serialize = (r: TxnRow) => ({
  ...r,
  amount: amountOf(r.amount),
  originalAmount: r.originalAmount === null ? null : amountOf(r.originalAmount),
});
type Txn = ReturnType<typeof serialize>;

const ymdOf = (d: string | Date) =>
  d instanceof Date ? d.toISOString().slice(0, 10) : d.slice(0, 10);

/** The INR amount to store plus the original-currency columns. */
async function convert(
  amount: number,
  currency: Currency,
  date: string,
  manualRate?: number,
) {
  if (currency === "INR")
    return {
      amount,
      originalAmount: null,
      originalCurrency: null,
      fxRate: null,
    };
  const rate = manualRate ?? (await fxService.forDate(currency, date)).rate;
  return {
    amount: Math.round(amount * rate),
    originalAmount: amount,
    originalCurrency: currency,
    fxRate: rate,
  };
}

const check = <R extends { ok: boolean; message?: string }>(r: R) => {
  if (!r.ok) throw new AppError(400, r.message!);
  return r as Extract<R, { ok: true }>;
};

class TransactionService {
  async get(userId: number, id: number) {
    const [row] = await getQuery.execute({ userId, id });
    return row ? serialize(row) : null;
  }

  async mustGet(userId: number, id: number) {
    const txn = await this.get(userId, id);
    if (!txn) throw new AppError(404, NOT_FOUND);
    return txn;
  }

  /** The saved row for a create the client already sent once, if any. */
  private async byClientId(userId: number, clientId?: string) {
    if (!clientId) return null;
    const row = await byClientIdQuery.execute({ userId, clientId });
    return row ? this.get(userId, row.id) : null;
  }

  async list(
    userId: number,
    { limit = 30, offset = 0, ...query }: ListTxnQuery,
  ) {
    const f = filtersOf(query);
    const where = txnWhere(userId, f);
    const pageSize = Math.min(limit, 100);
    const [rows, [totals]] = await Promise.all([
      selectTxns()
        .where(where)
        .orderBy(desc(T.date), desc(T.id))
        .limit(pageSize + 1)
        .offset(offset),
      aggregate(f, { count, income, expense }).where(where),
    ]);
    const items = rows.slice(0, pageSize);
    const dates = [...new Set(items.map((i) => i.date))];
    const dayRows = dates.length
      ? await aggregate(f, { date: dayKey, income, expense })
          .where(and(where, inArray(T.date, dates)))
          .groupBy(T.date)
      : [];
    return {
      items: items.map(serialize),
      hasMore: rows.length > pageSize,
      totals: {
        count: totals?.count ?? 0,
        income: amountOf(totals?.income),
        expense: amountOf(totals?.expense),
      },
      /** Whole-day totals for the days on this page, newest first. */
      dayTotals: dayRows
        .map((d) => ({
          date: d.date,
          income: amountOf(d.income),
          expense: amountOf(d.expense),
        }))
        .sort(byDateDesc),
    };
  }

  /**
   * Totals, per-day and per-category totals for everything the filters match,
   * plus the totals over `prevFrom`–`prevTo` (same filters) to compare against.
   */
  async summary(
    userId: number,
    { prevFrom, prevTo, ...query }: TxnSummaryQuery,
  ) {
    if ((prevFrom === undefined) !== (prevTo === undefined))
      throw new AppError(400, "Send both prevFrom and prevTo, or neither");
    const f = filtersOf(query);
    const where = txnWhere(userId, f);
    const total = sql<string>`sum(${T.amount})`;
    const [[totals], days, categories, prev] = await Promise.all([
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
      prevFrom && prevTo
        ? aggregate(f, { income, expense }).where(
            txnWhere(userId, { ...f, from: prevFrom, to: prevTo }),
          )
        : null,
    ]);
    return {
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
    };
  }

  async csv(userId: number, query: TxnFilterQuery) {
    const rows = await selectTxns()
      .where(txnWhere(userId, filtersOf(query)))
      .orderBy(desc(T.date), desc(T.id));
    const header = [
      "Date",
      "Type",
      "Category",
      "Payment method",
      "Book",
      "Event",
      "Amount (INR)",
      "Note",
      "Original amount",
      "Original currency",
      "Exchange rate",
    ];
    const lines = rows.map((r) =>
      [
        r.date,
        r.type === "credit" ? "Credit" : "Debit",
        r.category.name,
        r.account.name,
        r.book.name,
        r.event?.name,
        (amountOf(r.amount) / 100).toFixed(2),
        r.note,
        r.originalAmount === null
          ? ""
          : (amountOf(r.originalAmount) / 100).toFixed(2),
        r.originalCurrency,
        r.fxRate,
      ]
        .map(csvEscape)
        .join(","),
    );
    return [header.join(","), ...lines].join("\n");
  }

  /** Offline-safe: a create carrying a `clientId` already saved returns that row. */
  async create(userId: number, body: CreateTxn): Promise<Txn> {
    const again = await this.byClientId(userId, body.clientId);
    if (again) return again;
    const { currency = "INR", fxRate, ...rest } = body;
    const [cat, account, book, event, money] = await Promise.all([
      categoryService.ofType(userId, body.categoryId, body.type),
      accountService.resolve(userId, body.accountId),
      bookService.resolve(userId, body.bookId),
      eventService.resolve(userId, body.eventId),
      convert(body.amount, currency, body.date, fxRate),
    ]);
    for (const r of [cat, account, book, event]) check(r);
    try {
      const [row] = await db
        .insert(T)
        .values({
          ...rest,
          accountId: check(account).id,
          bookId: check(book).id,
          eventId: check(event).id,
          ...money,
          note: body.note?.trim() || null,
          userId,
        })
        .returning({ id: T.id });
      return (await this.get(userId, row!.id))!;
    } catch (e) {
      // The same create raced in twice: answer with the one that won.
      const won = isUniqueViolation(e)
        ? await this.byClientId(userId, body.clientId)
        : null;
      if (won) return won;
      throw e;
    }
  }

  /**
   * Latest edit wins (`editVerdict`). An entry may stay on an account or book
   * archived since; only moving it onto one is refused.
   */
  async update(userId: number, id: number, body: UpdateTxn) {
    const existing = await this.mustGet(userId, id);
    const verdict = editVerdict(existing.updatedAt, body);
    if (verdict === "stale") {
      const { message, data } = staleEdit(existing);
      throw new AppError(409, message, data);
    }
    const type = body.type ?? existing.type;
    const categoryId = body.categoryId ?? existing.category.id;
    check(await categoryService.ofType(userId, categoryId, type));
    const accountId =
      body.accountId !== undefined && body.accountId !== existing.account.id
        ? check(await accountService.resolve(userId, body.accountId)).id
        : undefined;
    const bookId =
      body.bookId !== undefined && body.bookId !== existing.book.id
        ? check(await bookService.resolve(userId, body.bookId)).id
        : undefined;
    const eventId =
      body.eventId !== undefined
        ? check(await eventService.resolve(userId, body.eventId)).id
        : undefined;

    // Re-convert only when the amount, currency or rate changed; keep the
    // original rate unless a new one is given or the currency changed.
    const prevCurrency = (existing.originalCurrency ?? "INR") as Currency;
    const currency = body.currency ?? prevCurrency;
    const sameCurrency = currency === prevCurrency;
    const money =
      body.amount !== undefined ||
      body.currency !== undefined ||
      body.fxRate !== undefined
        ? await convert(
            body.amount ??
              (sameCurrency && existing.originalAmount !== null
                ? existing.originalAmount
                : existing.amount),
            currency,
            body.date ?? ymdOf(existing.date),
            body.fxRate ??
              (sameCurrency ? (existing.fxRate ?? undefined) : undefined),
          )
        : {};
    await db
      .update(T)
      .set({
        type,
        categoryId,
        ...money,
        ...(accountId !== undefined && { accountId }),
        ...(bookId !== undefined && { bookId }),
        ...(eventId !== undefined && { eventId }),
        ...(body.date !== undefined && { date: body.date }),
        ...(body.note !== undefined && { note: body.note?.trim() || null }),
      })
      .where(and(eq(T.id, id), eq(T.userId, userId)));
    const overwrite = verdict === "overwrite";
    return {
      txn: {
        ...(await this.get(userId, id))!,
        /** What this edit replaced when it won over a change made elsewhere. */
        replaced: overwrite ? existing : null,
      },
      message: overwrite
        ? "Transaction updated, replacing a change from another device"
        : "Transaction updated",
    };
  }

  /** Deleting your copy of a tagged split means "don't add it", so the owner's later edits don't bring it back. */
  async remove(userId: number, id: number) {
    const row = await db.transaction(async (tx) => {
      const [deleted] = await tx
        .delete(T)
        .where(and(eq(T.id, id), eq(T.userId, userId)))
        .returning();
      if (!deleted) throw new AppError(404, NOT_FOUND);
      if (deleted.sharedSplitId)
        await tx
          .insert(sharedSplitPrefsTable)
          .values({
            splitId: deleted.sharedSplitId,
            userId,
            decision: "skipped",
          })
          .onConflictDoUpdate({
            target: [
              sharedSplitPrefsTable.splitId,
              sharedSplitPrefsTable.userId,
            ],
            set: { decision: "skipped", decidedAt: new Date() },
          });
      return deleted;
    });
    // Its files lost their transaction: remove them from storage, off the request.
    attachmentService.sweepOrphans().catch(console.error);
    return {
      ...row,
      amount: amountOf(row.amount),
      originalAmount:
        row.originalAmount === null ? null : amountOf(row.originalAmount),
    };
  }
}

export const transactionService = new TransactionService();
