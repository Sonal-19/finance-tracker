import { db, type Executor } from "$/db";
import { clientColumns, p } from "$/db/prepared";
import {
  booksTable as B,
  categoriesTable,
  paymentClaimsTable,
  recurringRulesTable as R,
  splitsTable as S,
  transactionsTable as T,
} from "$/db/schema";
import { AppError, unique } from "$/lib/errors";
import { DEFAULT_BOOK } from "$/lib/utils/defaults";
import { amountOf } from "$/lib/utils/money";
import type {
  CreateBook,
  UpdateBook,
} from "$/lib/validations/book-validations";
import {
  and,
  desc,
  eq,
  inArray,
  isNotNull,
  type Placeholder,
  type SQL,
  sql,
} from "drizzle-orm";

const DUPLICATE = "You already have a book with this name";
const NOT_FOUND = "Book not found";

// Correlated subqueries on `transactions_book_idx` (book id, type, amount):
// one round trip answered from indexes. drizzle drops the table prefix in a
// single-table select, so the outer column is spelled out.
const ofBook = (column: string) => sql.raw(`${column} = "books"."id"`);
const txnSum = (type: "credit" | "debit") =>
  sql<string>`(select coalesce(sum(t.amount), 0) from ${T} t where ${ofBook("t.book_id")} and t.type = ${sql.raw(`'${type}'`)})`;
const summaryColumns = {
  book: B,
  spent: txnSum("debit"),
  received: txnSum("credit"),
  count: sql<number>`(select count(*) from ${T} t where ${ofBook("t.book_id")})::int`,
  pendingClaims: sql<number>`(select count(*) from ${paymentClaimsTable} c where ${ofBook("c.book_id")} and c.status = 'pending')::int`,
  usage: sql<number>`(
    (select count(*) from ${T} t where ${ofBook("t.book_id")})
    + (select count(*) from ${R} r where ${ofBook("r.book_id")})
    + (select count(*) from ${S} s where ${ofBook("s.book_id")})
  )::int`,
};
const byDefaultFirst = [sql`${B.defaultSince} nulls last`, B.id] as const;

const summariesQuery = db
  .select(summaryColumns)
  .from(B)
  .where(eq(B.userId, p("userId")))
  .orderBy(...byDefaultFirst)
  .prepare("book_summaries");

const summaryQuery = db
  .select(summaryColumns)
  .from(B)
  .where(and(eq(B.userId, p("userId")), eq(B.id, p("id"))))
  .prepare("book_summary");

/** The default one, else the oldest active one. */
const defaultQuery = db
  .select({ id: B.id })
  .from(B)
  .where(and(eq(B.userId, p("userId")), eq(B.status, "active")))
  .orderBy(...byDefaultFirst)
  .limit(1)
  .prepare("book_default");

const ownedQuery = db.query.booksTable
  .findFirst({ where: { id: p("id"), userId: p("userId") } })
  .prepare("book_owned");

const spendByCategoryQuery = db
  .select({
    id: categoriesTable.id,
    name: categoriesTable.name,
    icon: categoriesTable.icon,
    color: categoriesTable.color,
    total: sql<string>`sum(${T.amount})`,
    count: sql<number>`count(*)::int`,
  })
  .from(T)
  .innerJoin(categoriesTable, eq(categoriesTable.id, T.categoryId))
  .where(
    and(
      eq(T.userId, p("userId")),
      eq(T.bookId, p("bookId")),
      eq(T.type, "debit"),
    ),
  )
  .groupBy(categoriesTable.id)
  .orderBy(desc(sql`sum(${T.amount})`))
  .prepare("book_spend_by_category");

type SummaryRow = Awaited<ReturnType<typeof summariesQuery.execute>>[number];
const toSummary = ({ book, ...r }: SummaryRow) => {
  const spent = amountOf(r.spent);
  const received = amountOf(r.received);
  return {
    ...book,
    spent,
    received,
    /** Spent on someone's behalf and not yet received back. */
    outstanding: spent - received,
    count: r.count,
    /** "I've paid" reports from share links waiting for a decision. */
    pendingClaims: r.pendingClaims,
    /** Transactions, recurring rules and splits referencing this book. */
    usage: r.usage,
  };
};

class BookService {
  /** Every new user starts with one book that counts in their totals. */
  seedDefaults(ex: Executor, userId: number) {
    return ex
      .insert(B)
      .values({ ...DEFAULT_BOOK, userId, defaultSince: new Date() })
      .returning();
  }

  /** The user's default book, else their oldest active one (created if none). */
  async defaultId(userId: number, ex: Executor = db) {
    const [row] =
      ex === db
        ? await defaultQuery.execute({ userId })
        : await ex
            .select({ id: B.id })
            .from(B)
            .where(and(eq(B.userId, userId), eq(B.status, "active")))
            .orderBy(...byDefaultFirst)
            .limit(1);
    return row?.id ?? (await this.seedDefaults(ex, userId))[0]!.id;
  }

  owned(userId: number, id: number) {
    return ownedQuery.execute({ id, userId });
  }

  /** A requested book (the user's, not archived) or the default one. */
  async resolve(userId: number, requested?: number | null) {
    if (!requested)
      return { ok: true as const, id: await this.defaultId(userId) };
    const b = await this.owned(userId, requested);
    if (!b) return { ok: false as const, message: NOT_FOUND };
    if (b.status === "archived")
      return { ok: false as const, message: `"${b.name}" is archived` };
    return { ok: true as const, id: b.id };
  }

  /**
   * Which transactions count in the user's own income/expense numbers: one
   * book when asked for, else every `included` book (money paid on someone's
   * behalf stays out of reports and budgets).
   */
  countedCond(
    userId: number | Placeholder,
    bookId?: number | Placeholder,
  ): SQL {
    if (bookId) return eq(T.bookId, bookId);
    return inArray(
      T.bookId,
      db
        .select({ id: B.id })
        .from(B)
        .where(and(eq(B.userId, userId), eq(B.totals, "included"))),
    );
  }

  async list(userId: number) {
    return (await summariesQuery.execute({ userId })).map(toSummary);
  }

  async summary(userId: number, id: number) {
    const [row] = await summaryQuery.execute({ userId, id });
    if (!row) throw new AppError(404, NOT_FOUND);
    return toSummary(row);
  }

  async detail(userId: number, id: number) {
    const [book, byCategory] = await Promise.all([
      this.summary(userId, id),
      spendByCategoryQuery.execute({ userId, bookId: id }),
    ]);
    return {
      book,
      byCategory: byCategory.map((c) => ({ ...c, total: amountOf(c.total) })),
    };
  }

  async create(userId: number, body: CreateBook) {
    const [row] = await unique(
      () =>
        db
          .insert(B)
          .values({
            ...body,
            name: body.name.trim(),
            note: body.note?.trim() || null,
            userId,
          })
          .returning(clientColumns(B)),
      DUPLICATE,
    );
    return row!;
  }

  /** Returns the message for what changed (archived / restored / updated). */
  async update(userId: number, id: number, body: UpdateBook) {
    const book = await this.owned(userId, id);
    if (!book) throw new AppError(404, NOT_FOUND);
    if (body.status === "archived" && book.defaultSince)
      throw new AppError(
        400,
        "Make another book the default before archiving this one",
      );
    const statusChanged = body.status && body.status !== book.status;
    await unique(
      () =>
        db
          .update(B)
          .set({
            ...body,
            ...(body.name && { name: body.name.trim() }),
            ...(body.note !== undefined && { note: body.note?.trim() || null }),
            ...(statusChanged && {
              archivedAt: body.status === "archived" ? new Date() : null,
            }),
          })
          .where(and(eq(B.id, id), eq(B.userId, userId))),
      DUPLICATE,
    );
    if (body.status === "archived") return `${book.name} archived`;
    if (body.status === "active" && book.status === "archived")
      return `${book.name} restored`;
    return "Book updated";
  }

  async makeDefault(userId: number, id: number) {
    const book = await this.owned(userId, id);
    if (!book) throw new AppError(404, NOT_FOUND);
    if (book.status === "archived")
      throw new AppError(400, "Restore the book first");
    await db.transaction(async (tx) => {
      await tx
        .update(B)
        .set({ defaultSince: null })
        .where(and(eq(B.userId, userId), isNotNull(B.defaultSince)));
      await tx
        .update(B)
        .set({ defaultSince: new Date() })
        .where(and(eq(B.id, id), eq(B.userId, userId)));
    });
    return book;
  }

  /** Only an unused, non-default book can go; others are archived instead. */
  async remove(userId: number, id: number) {
    const book = await this.summary(userId, id);
    if (book.defaultSince)
      throw new AppError(400, "You can't delete your default book");
    if (book.usage > 0)
      throw new AppError(
        409,
        `${book.name} has ${book.usage} ${book.usage === 1 ? "record" : "records"}. Archive it instead to keep your history.`,
      );
    await db.delete(B).where(and(eq(B.id, id), eq(B.userId, userId)));
    return book;
  }
}

export const bookService = new BookService();
