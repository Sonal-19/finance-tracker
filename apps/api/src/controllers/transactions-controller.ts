import { and, desc, eq } from "drizzle-orm";

import Elysia, { t } from "elysia";
import { db } from "$/db";
import {
  sharedSplitPrefsTable,
  transactionsTable,
  txnTypes,
} from "$/db/schema";
import { accountService } from "$/lib/services/account-service";
import { sweepOrphanAttachments } from "$/lib/services/attachment-service";
import { bookService } from "$/lib/services/book-service";
import { foreignCurrencies, fxService } from "$/lib/services/fx-service";
import {
  getTransaction,
  listTransactions,
  ownedCategory,
  ownedEventId,
  selectTxns,
  summarizeTransactions,
  type TxnFilters,
  txnWhere,
} from "$/lib/services/transaction-service";
import { isUniqueViolation } from "$/lib/services/username-service";
import { csvEscape, fail, ok } from "$/lib/utils";
import { amountOf } from "$/lib/utils/money";
import { tEnum } from "$/lib/utils/schema";
import { editVerdict, staleEdit, tClientId, tSyncMeta } from "$/lib/utils/sync";
import { protectedUser } from "$/pre-processor";

const tDate = t.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" });
const tAmount = t.Integer({ exclusiveMinimum: 0, maximum: 100_000_000_000 });

const filterQuery = t.Object({
  type: t.Optional(tEnum(txnTypes)),
  categoryIds: t.Optional(t.String()),
  accountId: t.Optional(t.Numeric({ minimum: 1 })),
  bookId: t.Optional(t.Numeric({ minimum: 1 })),
  /** 0 = transactions not in any event */
  eventId: t.Optional(t.Numeric({ minimum: 0 })),
  from: t.Optional(tDate),
  to: t.Optional(tDate),
  q: t.Optional(t.String({ maxLength: 100 })),
  minAmount: t.Optional(t.Numeric({ minimum: 0 })),
  maxAmount: t.Optional(t.Numeric()),
});

type FilterQuery = typeof filterQuery.static;

function toFilters(q: FilterQuery): TxnFilters {
  return {
    type: q.type,
    accountId: q.accountId,
    bookId: q.bookId,
    eventId: q.eventId,
    from: q.from,
    to: q.to,
    q: q.q,
    categoryIds: q.categoryIds
      ?.split(",")
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0),
    minAmount: q.minAmount,
    maxAmount: q.maxAmount,
  };
}

const currencies = ["INR", ...foreignCurrencies] as const;
type Currency = (typeof currencies)[number];

/** Resolves the INR amount to store plus the original-currency columns. */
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

const txnBody = t.Object({
  type: tEnum(txnTypes),
  /** In `currency` (INR when omitted). Stored converted to INR. */
  amount: tAmount,
  currency: t.Optional(tEnum(currencies)),
  /** Optional manual rate (e.g. what the bank actually charged). */
  fxRate: t.Optional(t.Number({ exclusiveMinimum: 0, maximum: 100_000 })),
  categoryId: t.Integer({ minimum: 1 }),
  date: tDate,
  /** Omitted = the user's default account. */
  accountId: t.Optional(t.Integer({ minimum: 1 })),
  /** Omitted = the user's default book. */
  bookId: t.Optional(t.Integer({ minimum: 1 })),
  eventId: t.Optional(t.Nullable(t.Integer({ minimum: 1 }))),
  note: t.Optional(t.Nullable(t.String({ maxLength: 500 }))),
});

/** The saved row for a create the client already sent once, if any. */
async function txnByClientId(userId: number, clientId: string | undefined) {
  if (!clientId) return null;
  const [row] = await db
    .select({ id: transactionsTable.id })
    .from(transactionsTable)
    .where(
      and(
        eq(transactionsTable.userId, userId),
        eq(transactionsTable.clientId, clientId),
      ),
    )
    .limit(1);
  return row ? getTransaction(userId, row.id) : null;
}

const ymdOf = (d: string | Date) =>
  d instanceof Date ? d.toISOString().slice(0, 10) : d.slice(0, 10);

export const transactionsController = new Elysia({
  name: "transactions_controller",
  prefix: "/transactions",
})
  .use(protectedUser)
  .get(
    "/",
    async ({ user, query }) => {
      const limit = Math.min(query.limit ?? 30, 100);
      const offset = query.offset ?? 0;
      return ok(
        await listTransactions(user.id, toFilters(query), { limit, offset }),
      );
    },
    {
      query: t.Composite([
        filterQuery,
        t.Object({
          limit: t.Optional(t.Numeric({ minimum: 1 })),
          offset: t.Optional(t.Numeric({ minimum: 0 })),
        }),
      ]),
    },
  )
  /** Totals, daily bars and categories for everything the filters match. */
  .get(
    "/summary",
    async ({ user, query, status }) => {
      const { prevFrom, prevTo } = query;
      if ((prevFrom === undefined) !== (prevTo === undefined))
        return status(400, fail("Send both prevFrom and prevTo, or neither"));
      return ok(
        await summarizeTransactions(
          user.id,
          toFilters(query),
          prevFrom && prevTo ? { from: prevFrom, to: prevTo } : undefined,
        ),
      );
    },
    {
      query: t.Composite([
        filterQuery,
        t.Object({
          /** Same filters over these dates, to compare against. */
          prevFrom: t.Optional(tDate),
          prevTo: t.Optional(tDate),
        }),
      ]),
    },
  )
  .get(
    "/export.csv",
    async ({ user, query, set }) => {
      const rows = await selectTxns()
        .where(txnWhere(user.id, toFilters(query)))
        .orderBy(desc(transactionsTable.date), desc(transactionsTable.id));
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
      set.headers["Content-Type"] = "text/csv; charset=utf-8";
      set.headers["Content-Disposition"] =
        `attachment; filename="transactions-${new Date().toISOString().slice(0, 10)}.csv"`;
      return [header.join(","), ...lines].join("\n");
    },
    { query: filterQuery },
  )
  .get(
    "/:id",
    async ({ user, params, status }) => {
      const txn = await getTransaction(user.id, params.id);
      return txn ? ok(txn) : status(404, fail("Transaction not found"));
    },
    { params: t.Object({ id: t.Numeric() }) },
  )
  .post(
    "/",
    async ({ user, body, status }) => {
      const again = await txnByClientId(user.id, body.clientId);
      if (again) return ok(again, "Transaction added");
      const { currency = "INR", fxRate, ...rest } = body;
      // Independent lookups: one round of queries instead of five in a row.
      const [cat, account, book, event, money] = await Promise.all([
        ownedCategory(user.id, body.categoryId, body.type),
        accountService.resolve(user.id, body.accountId),
        bookService.resolve(user.id, body.bookId),
        ownedEventId(user.id, body.eventId),
        convert(body.amount, currency, body.date, fxRate),
      ]);
      if (!cat.ok) return status(400, fail(cat.message));
      if (!account.ok) return status(400, fail(account.message));
      if (!book.ok) return status(400, fail(book.message));
      if (!event.ok) return status(400, fail(event.message));
      let row: { id: number } | undefined;
      try {
        [row] = await db
          .insert(transactionsTable)
          .values({
            ...rest,
            accountId: account.id,
            bookId: book.id,
            eventId: event.id,
            ...money,
            note: body.note?.trim() || null,
            userId: user.id,
          })
          .returning({ id: transactionsTable.id });
      } catch (e) {
        // The same create raced in twice: answer with the one that won.
        const won = isUniqueViolation(e)
          ? await txnByClientId(user.id, body.clientId)
          : null;
        if (won) return ok(won, "Transaction added");
        throw e;
      }
      return ok(await getTransaction(user.id, row!.id), "Transaction added");
    },
    { body: t.Composite([txnBody, t.Object({ clientId: tClientId })]) },
  )
  .patch(
    "/:id",
    async ({ user, params, body, status }) => {
      const existing = await getTransaction(user.id, params.id);
      if (!existing) return status(404, fail("Transaction not found"));
      const verdict = editVerdict(existing.updatedAt, body);
      if (verdict === "stale") return status(409, staleEdit(existing));
      const type = body.type ?? existing.type;
      const categoryId = body.categoryId ?? existing.category.id;
      const cat = await ownedCategory(user.id, categoryId, type);
      if (!cat.ok) return status(400, fail(cat.message));
      // An entry may stay on an account or book archived since; only moving
      // it onto one is refused.
      let accountId: number | undefined;
      if (
        body.accountId !== undefined &&
        body.accountId !== existing.account.id
      ) {
        const account = await accountService.resolve(user.id, body.accountId);
        if (!account.ok) return status(400, fail(account.message));
        accountId = account.id;
      }
      let bookId: number | undefined;
      if (body.bookId !== undefined && body.bookId !== existing.book.id) {
        const book = await bookService.resolve(user.id, body.bookId);
        if (!book.ok) return status(400, fail(book.message));
        bookId = book.id;
      }
      let eventId: number | null | undefined;
      if (body.eventId !== undefined) {
        const event = await ownedEventId(user.id, body.eventId);
        if (!event.ok) return status(400, fail(event.message));
        eventId = event.id;
      }
      // Re-convert only when the amount, currency or rate changed. Keep the
      // rate originally used unless a new one is given or the currency changed.
      const prevCurrency = (existing.originalCurrency ?? "INR") as Currency;
      const currency = body.currency ?? prevCurrency;
      const reconvert =
        body.amount !== undefined ||
        body.currency !== undefined ||
        body.fxRate !== undefined;
      const money = reconvert
        ? await convert(
            body.amount ??
              (currency === prevCurrency && existing.originalAmount !== null
                ? existing.originalAmount
                : existing.amount),
            currency,
            body.date ?? ymdOf(existing.date),
            body.fxRate ??
              (currency === prevCurrency
                ? (existing.fxRate ?? undefined)
                : undefined),
          )
        : {};
      await db
        .update(transactionsTable)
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
        .where(
          and(
            eq(transactionsTable.id, params.id),
            eq(transactionsTable.userId, user.id),
          ),
        );
      return ok(
        {
          ...(await getTransaction(user.id, params.id))!,
          /** What this edit replaced when it won over a change made elsewhere. */
          replaced: verdict === "overwrite" ? existing : null,
        },
        verdict === "overwrite"
          ? "Transaction updated, replacing a change from another device"
          : "Transaction updated",
      );
    },
    {
      params: t.Object({ id: t.Numeric() }),
      body: t.Composite([t.Partial(txnBody), t.Object(tSyncMeta)]),
    },
  )
  .delete(
    "/:id",
    async ({ user, params, status }) => {
      const [row] = await db
        .delete(transactionsTable)
        .where(
          and(
            eq(transactionsTable.id, params.id),
            eq(transactionsTable.userId, user.id),
          ),
        )
        .returning();
      if (!row) return status(404, fail("Transaction not found"));
      // Its files lost their transaction: remove them from storage, off the request.
      sweepOrphanAttachments().catch(console.error);
      // Deleting your copy of a tagged split means "don't add it": remember that
      // so the owner's later edits don't bring it back.
      if (row.sharedSplitId)
        await db
          .insert(sharedSplitPrefsTable)
          .values({
            splitId: row.sharedSplitId,
            userId: user.id,
            decision: "skipped",
          })
          .onConflictDoUpdate({
            target: [
              sharedSplitPrefsTable.splitId,
              sharedSplitPrefsTable.userId,
            ],
            set: { decision: "skipped", decidedAt: new Date() },
          });
      return ok(
        {
          ...row,
          amount: amountOf(row.amount),
          originalAmount:
            row.originalAmount === null ? null : amountOf(row.originalAmount),
        },
        "Transaction deleted",
      );
    },
    { params: t.Object({ id: t.Numeric() }) },
  );
