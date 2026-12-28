import { db } from "$/db";
import { sharedSplitPrefsTable, transactionsTable as T } from "$/db/schema";
import { AppError, isUniqueViolation } from "$/lib/errors";
import { csvEscape } from "$/lib/utils";
import { byDateDesc } from "$/lib/utils/day-totals";
import { amountOf } from "$/lib/utils/money";
import { editVerdict, staleEdit } from "$/lib/utils/sync";
import { TOTALS_SCOPE } from "$/lib/utils/totals-scope";
import type {
  CreateTxn,
  Currency,
  ListTxnQuery,
  TxnFilterQuery,
  TxnSummaryQuery,
  UpdateTxn,
} from "$/lib/validations/transaction-validations";
import { and, desc, eq, inArray } from "drizzle-orm";

import { accountService } from "./account-service";
import { attachmentService } from "./attachment-service";
import { bookService } from "./book-service";
import { categoryService } from "./category-service";
import { eventService } from "./event-service";
import { convert } from "./transaction-money";
import {
  aggregate,
  byClientIdQuery,
  count,
  dayKey,
  expense,
  filtersOf,
  getQuery,
  income,
  orderOf,
  selectTxns,
  serialize,
  txnWhere,
} from "./transaction-queries";
import { assertNotSimilar } from "./transaction-similar";
import { summarize } from "./transaction-summary";

const NOT_FOUND = "Transaction not found";

type Txn = ReturnType<typeof serialize>;

const ymdOf = (d: string | Date) =>
  d instanceof Date ? d.toISOString().slice(0, 10) : d.slice(0, 10);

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

  private async byClientId(userId: number, clientId?: string) {
    if (!clientId) return null;
    const row = await byClientIdQuery.execute({ userId, clientId });
    return row ? this.get(userId, row.id) : null;
  }

  async list(
    userId: number,
    { limit = 30, offset = 0, sort, ...query }: ListTxnQuery,
  ) {
    const f = filtersOf(query);
    const where = txnWhere(userId, f);
    const pageSize = Math.min(limit, 100);
    const [rows, [totals]] = await Promise.all([
      selectTxns()
        .where(where)
        .orderBy(...orderOf(sort))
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
      scope: TOTALS_SCOPE,
      totals: {
        count: totals?.count ?? 0,
        income: amountOf(totals?.income),
        expense: amountOf(totals?.expense),
      },
      dayTotals: dayRows
        .map((d) => ({
          date: d.date,
          income: amountOf(d.income),
          expense: amountOf(d.expense),
        }))
        .sort(byDateDesc),
    };
  }

  summary(userId: number, query: TxnSummaryQuery) {
    return summarize(userId, query);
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

  async create(
    userId: number,
    body: CreateTxn,
    agentId?: number,
  ): Promise<Txn> {
    const again = await this.byClientId(userId, body.clientId);
    if (again) return again;
    const { currency = "INR", fxRate, confirmSimilar, ...rest } = body;
    const [cat, account, book, event, money] = await Promise.all([
      categoryService.ofType(userId, body.categoryId, body.type),
      accountService.resolve(userId, body.accountId),
      bookService.resolve(userId, body.bookId),
      eventService.resolve(userId, body.eventId),
      convert(body.amount, currency, body.date, fxRate),
    ]);
    for (const r of [cat, account, book, event]) check(r);
    if (agentId && !confirmSimilar)
      await assertNotSimilar(userId, { ...body, ...money });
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
          agentId,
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
        replaced: overwrite ? existing : null,
      },
      message: overwrite
        ? "Transaction updated, replacing a change from another device"
        : "Transaction updated",
    };
  }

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
