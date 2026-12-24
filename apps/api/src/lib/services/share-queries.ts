import { db } from "$/db";
import { p, param, variants } from "$/db/prepared";
import {
  bookSharesTable as S,
  booksTable,
  categoriesTable,
  type SelectBook,
  type SelectBookShare,
  type SelectPaymentClaim,
  transactionsTable as T,
} from "$/db/schema";
import { amountOf } from "$/lib/utils/money";
import { and, desc, eq, gte, lte, or, sql } from "drizzle-orm";

import { isExpired } from "./share-link";

export const SHARE_ROW_LIMIT = 2000;

export const findQuery = db
  .select({ share: S, book: booksTable })
  .from(S)
  .innerJoin(booksTable, eq(booksTable.id, S.bookId))
  .where(eq(S.token, p("token")))
  .limit(1)
  .prepare("share_find");

export const claimQuery = db.query.paymentClaimsTable
  .findFirst({ where: { id: p("id"), userId: p("userId") } })
  .prepare("share_claim");

export const pendingClaimsQuery = db.query.paymentClaimsTable
  .findMany({
    where: { shareId: p("shareId"), status: "pending" },
    columns: { id: true, amount: true, createdAt: true },
    orderBy: { id: "desc" },
  })
  .prepare("share_pending_claims");

export const refundCategoryQuery = db
  .select({ id: categoriesTable.id })
  .from(categoriesTable)
  .where(
    and(
      eq(categoriesTable.userId, p("userId")),
      eq(categoriesTable.type, "credit"),
    ),
  )
  .orderBy(sql`${categoriesTable.name} = 'Refund' desc`, categoriesTable.id)
  .limit(1)
  .prepare("share_refund_category");

export const fileQuery = db.query.attachmentsTable
  .findFirst({ where: { id: p("id"), userId: p("userId") } })
  .prepare("share_file");

type Visible = { from: boolean; to: boolean; separate: boolean };

const visibleShape = (share: SelectBookShare, book: SelectBook) =>
  shapeName({
    from: !!share.fromDate,
    to: !!share.toDate,
    separate: book.totals === "separate",
  });

const visibleCond = ({ from, to, separate }: Visible) =>
  and(
    eq(T.userId, p("userId")),
    eq(T.bookId, p("bookId")),
    from ? gte(T.date, p("fromDate")) : undefined,
    to ? or(lte(T.date, p("toDate")), eq(T.type, "credit")) : undefined,
    separate ? undefined : eq(T.type, "debit"),
  );

const perVisible = <Q>(build: (v: Visible) => Q) => {
  const byShape = variants((shape: string) =>
    build({
      from: shape.includes("f"),
      to: shape.includes("t"),
      separate: shape.includes("s"),
    }),
  );
  return (share: SelectBookShare, book: SelectBook) =>
    byShape(visibleShape(share, book));
};

export const visibleArgs = (share: SelectBookShare) => ({
  userId: share.userId,
  bookId: share.bookId,
  fromDate: share.fromDate,
  toDate: share.toDate,
});

export const entryRowsQuery = perVisible((v) =>
  db
    .select({
      id: T.id,
      type: T.type,
      amount: T.amount,
      date: T.date,
      note: T.note,
      category: {
        id: categoriesTable.id,
        name: categoriesTable.name,
        icon: categoriesTable.icon,
        color: categoriesTable.color,
      },
    })
    .from(T)
    .innerJoin(categoriesTable, eq(categoriesTable.id, T.categoryId))
    .where(visibleCond(v))
    .orderBy(desc(T.date), desc(T.id))
    .limit(SHARE_ROW_LIMIT + 1)
    .prepare(`share_entries_${shapeName(v)}`),
);

export const sumsQuery = perVisible((v) =>
  db
    .select({
      spent: sql<string>`coalesce(sum(${T.amount}) filter (where ${T.type} = 'debit'), 0)`,
      received: sql<string>`coalesce(sum(${T.amount}) filter (where ${T.type} = 'credit'), 0)`,
      count: sql<number>`count(*)::int`,
    })
    .from(T)
    .where(visibleCond(v))
    .prepare(`share_sums_${shapeName(v)}`),
);

const monthKey = sql<string>`to_char(${T.date}, 'YYYY-MM')`;

export const monthRowsQuery = perVisible((v) =>
  db
    .select({
      month: monthKey,
      type: T.type,
      categoryId: categoriesTable.id,
      name: categoriesTable.name,
      icon: categoriesTable.icon,
      color: categoriesTable.color,
      amount: sql<string>`sum(${T.amount})`,
      count: sql<number>`count(*)::int`,
    })
    .from(T)
    .innerJoin(categoriesTable, eq(categoriesTable.id, T.categoryId))
    .where(visibleCond(v))
    .groupBy(monthKey, T.type, categoriesTable.id)
    .prepare(`share_months_${shapeName(v)}`),
);

export const showsTransactionQuery = perVisible((v) =>
  db
    .select({ id: T.id })
    .from(T)
    .where(and(visibleCond(v), eq(T.id, p("transactionId"))))
    .limit(1)
    .prepare(`share_shows_${shapeName(v)}`),
);

function shapeName(v: Visible) {
  return (
    `${v.from ? "f" : ""}${v.to ? "t" : ""}${v.separate ? "s" : ""}` || "plain"
  );
}

export const listQuery = variants((shape: "all" | "book") =>
  db.query.bookSharesTable
    .findMany({
      where: {
        userId: p("userId"),
        ...(shape === "book" && { bookId: p("bookId") }),
      },
      orderBy: { id: "desc" },
    })
    .prepare(`share_list_${shape}`),
);

export const ownerClaimsQuery = variants((shape: "all" | "book") =>
  db.query.paymentClaimsTable
    .findMany({
      where: {
        userId: p("userId"),
        status: "pending",
        ...(shape === "book" && { bookId: p("bookId") }),
      },
      orderBy: { id: "desc" },
    })
    .prepare(`share_owner_claims_${shape}`),
);

export const recordViewQuery = db
  .update(S)
  .set({
    viewCount: sql`${S.viewCount} + 1`,
    lastViewedAt: sql`now()`,
    updatedAt: param<Date>("updatedAt"),
  })
  .where(eq(S.id, p("id")))
  .prepare("share_record_view");

type MonthRow = {
  month: string;
  type: "debit" | "credit";
  categoryId: number;
  name: string;
  icon: string;
  color: string;
  amount: string;
  count: number;
};

export function monthBreakdown(rows: MonthRow[]) {
  const months = new Map<
    string,
    {
      month: string;
      spent: number;
      received: number;
      count: number;
      categories: (Omit<MonthRow, "month" | "type" | "amount"> & {
        amount: number;
      })[];
    }
  >();
  for (const r of rows) {
    const m = months.get(r.month) ?? {
      month: r.month,
      spent: 0,
      received: 0,
      count: 0,
      categories: [],
    };
    const amount = amountOf(r.amount);
    m.count += r.count;
    if (r.type === "credit") m.received += amount;
    else {
      m.spent += amount;
      m.categories.push({
        categoryId: r.categoryId,
        name: r.name,
        icon: r.icon,
        color: r.color,
        amount,
        count: r.count,
      });
    }
    months.set(r.month, m);
  }
  return [...months.values()]
    .map((m) => ({
      ...m,
      categories: m.categories.sort(
        (a, b) => b.amount - a.amount || a.categoryId - b.categoryId,
      ),
    }))
    .sort((a, b) => b.month.localeCompare(a.month));
}

export const serialize = ({
  passwordHash,
  secret: _secret,
  userId: _userId,
  ...s
}: SelectBookShare) => ({
  ...s,
  protection: passwordHash ? ("password" as const) : ("open" as const),
  expired: isExpired(s),
});

export const serializeClaim = (c: SelectPaymentClaim) => ({
  id: c.id,
  bookId: c.bookId,
  amount: c.amount,
  payerName: c.payerName,
  reference: c.reference,
  status: c.status,
  createdAt: c.createdAt,
});
