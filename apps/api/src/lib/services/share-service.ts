import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { db } from "$/db";
import { p, param, variants } from "$/db/prepared";
import {
  bookSharesTable as S,
  booksTable,
  categoriesTable,
  paymentClaimsTable as C,
  type SelectBook,
  type SelectBookShare,
  type SelectPaymentClaim,
  transactionsTable as T,
} from "$/db/schema";
import { AppError, isUniqueViolation } from "$/lib/errors";
import { csvEscape } from "$/lib/utils";
import { amountOf, formatAmount } from "$/lib/utils/money";
import { today } from "$/lib/utils/period";
import type {
  CreateShare,
  PaymentClaim,
  ShareBody,
} from "$/lib/validations/share-validations";
import { and, desc, eq, gte, lte, or, sql } from "drizzle-orm";

import { accountService } from "./account-service";
import { attachmentService } from "./attachment-service";
import { bookService } from "./book-service";
import { rateLimitService } from "./rate-limit-service";
import { deliver } from "./reminder-service";
import { storageService } from "./storage-service";
import { userCacheService } from "./user-cache-service";

/* ---------- link primitives (book and person links) ---------- */

/** Characters in a new link's token: 6 base64url characters = 36 random
 * bits (~69 billion). Short enough to type; guessing is held back by the
 * per-IP miss limit in `lookupFrom`. Older 22-character links still work. */
export const SHARE_TOKEN_LENGTH = 6;
export const newShareToken = () =>
  randomBytes(6).toString("base64url").slice(0, SHARE_TOKEN_LENGTH);
export const newShareSecret = () => randomBytes(32).toString("hex");

export const isExpired = (s: Pick<SelectBookShare, "expiresOn">) =>
  !!s.expiresOn && s.expiresOn < today();

/** Inserts a link under a fresh token. Short tokens can collide (rarely):
 * the unique index refuses it, so draw another. */
export async function insertWithToken<R>(
  insert: (token: string) => Promise<R>,
) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await insert(newShareToken());
    } catch (e) {
      if (!isUniqueViolation(e) || attempt >= 4) throw e;
    }
  }
}

/** Wrong tokens one IP may try per window before every lookup from it
 * answers "not found" (keeps 6-character tokens from being guessed). Book
 * and person links share the count. */
const MISS_LIMIT = 30;
const MISS_WINDOW_MS = 15 * 60 * 1000;

/** Runs a token lookup, counting misses per IP. */
export async function lookupFrom<R>(
  ip: string,
  find: () => Promise<R | undefined>,
): Promise<R | null | undefined> {
  const key = `share-miss:${ip}`;
  if (rateLimitService.isOver(key, MISS_LIMIT)) return null;
  const found = await find();
  if (!found) rateLimitService.hit(key, MISS_LIMIT, MISS_WINDOW_MS);
  return found;
}

/** What every kind of link (book or person) keeps to lock itself. */
type Lockable = Pick<SelectBookShare, "secret" | "passwordHash">;

/** What the unlock cookie must hold. It is tied to the link's secret and its
 * current password, so changing or removing the password locks everyone out. */
export const shareCookieValue = (s: Lockable) =>
  createHmac("sha256", s.secret)
    .update(s.passwordHash ?? "")
    .digest("hex");

export function isUnlocked(s: Lockable, cookie: unknown) {
  if (!s.passwordHash) return true;
  if (typeof cookie !== "string") return false;
  const want = Buffer.from(shareCookieValue(s));
  const got = Buffer.from(cookie);
  return want.length === got.length && timingSafeEqual(want, got);
}

/** Reads a request cookie by name (the controller's `cookie` jar). */
export type CookieReader = (name: string) => unknown;

/** Password check for an unlock; throws 401 on a wrong one. */
export async function checkSharePassword(s: Lockable, password: string) {
  if (s.passwordHash && !(await Bun.password.verify(password, s.passwordHash)))
    throw new AppError(401, "Wrong password");
}

/** Columns for the fields every kind of link shares; a new password also
 * gets a new secret, which locks every browser again. */
export async function linkValues(body: {
  message?: string | null;
  expiresOn?: string | null;
  password?: string | null;
  upiId?: string | null;
  payeeName?: string | null;
  payButton?: SelectBookShare["payButton"];
}) {
  return {
    ...(body.message !== undefined && {
      message: body.message?.trim() || null,
    }),
    ...(body.expiresOn !== undefined && { expiresOn: body.expiresOn }),
    ...(body.upiId !== undefined && { upiId: body.upiId?.trim() || null }),
    ...(body.payeeName !== undefined && {
      payeeName: body.payeeName?.trim() || null,
    }),
    ...(body.payButton && { payButton: body.payButton }),
    ...(body.password !== undefined && {
      passwordHash: body.password
        ? await Bun.password.hash(body.password)
        : null,
      secret: newShareSecret(),
    }),
  };
}

export const LINK_NOT_FOUND = "This link doesn't exist or has expired";
export const LOCKED = "Enter the password first";
export const CLAIM_LIMIT = 5;
export const CLAIM_WINDOW_MS = 60 * 60 * 1000;
export const UNLOCK_LIMIT = 10;
export const UNLOCK_WINDOW_MS = 10 * 60 * 1000;
/** Unanswered reports one link may hold, so it can't be flooded. */
export const MAX_PENDING_CLAIMS = 10;

/** Counts one unlock attempt per token and IP; throws 429 past the limit. */
export function unlockAttempt(key: string) {
  if (!rateLimitService.hit(key, UNLOCK_LIMIT, UNLOCK_WINDOW_MS))
    throw new AppError(429, "Too many attempts. Try again in a few minutes.");
}

/** Throws 429 when one IP reports too often or the link has a full queue. */
export function claimAttempt(key: string, pending: number) {
  if (!rateLimitService.hit(key, CLAIM_LIMIT, CLAIM_WINDOW_MS))
    throw new AppError(429, "Too many reports. Try again later.");
  if (pending >= MAX_PENDING_CLAIMS)
    throw new AppError(429, "There are already reports waiting to be checked");
}

/** A file name that is safe in a Content-Disposition header. */
export const safeFileName = (name: string) =>
  name.replace(/[^a-zA-Z0-9 _-]/g, "_");

/* ---------- queries ---------- */

/** Rows a public page shows at most (newest first). */
export const SHARE_ROW_LIMIT = 2000;

const findQuery = db
  .select({ share: S, book: booksTable })
  .from(S)
  .innerJoin(booksTable, eq(booksTable.id, S.bookId))
  .where(eq(S.token, p("token")))
  .limit(1)
  .prepare("share_find");

const claimQuery = db.query.paymentClaimsTable
  .findFirst({ where: { id: p("id"), userId: p("userId") } })
  .prepare("share_claim");

const pendingClaimsQuery = db.query.paymentClaimsTable
  .findMany({
    where: { shareId: p("shareId"), status: "pending" },
    columns: { id: true, amount: true, createdAt: true },
    orderBy: { id: "desc" },
  })
  .prepare("share_pending_claims");

/** "Refund" when the user still has it, else their first income category. */
const refundCategoryQuery = db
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

const fileQuery = db.query.attachmentsTable
  .findFirst({ where: { id: p("id"), userId: p("userId") } })
  .prepare("share_file");

/* ---------- what the public page shows ---------- */

/** Entries of the shared book the viewer may see. A `separate` book shows
 * what was spent and what came back; any other book only its expenses.
 * The link's period bounds the expenses on both sides, but payments only
 * from its start: one made after the period ended still pays it off. */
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

/** One prepared statement per visibility shape of a link. */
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

const visibleArgs = (share: SelectBookShare) => ({
  userId: share.userId,
  bookId: share.bookId,
  fromDate: share.fromDate,
  toDate: share.toDate,
});

const entryRowsQuery = perVisible((v) =>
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

const sumsQuery = perVisible((v) =>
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

/** One row per month, type and category: the whole period, not just the rows listed. */
const monthRowsQuery = perVisible((v) =>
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

const showsTransactionQuery = perVisible((v) =>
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

const listQuery = variants((shape: "all" | "book") =>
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

const ownerClaimsQuery = variants((shape: "all" | "book") =>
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

const recordViewQuery = db
  .update(S)
  .set({
    viewCount: sql`${S.viewCount} + 1`,
    lastViewedAt: sql`now()`,
    // A view isn't an edit.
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

/** Per month (newest first): what was spent and received, and the spending
 * by category (biggest first). */
function monthBreakdown(rows: MonthRow[]) {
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

/** The owner's view of a link: no password hash, no cookie secret. */
const serialize = ({
  passwordHash,
  secret: _secret,
  userId: _userId,
  ...s
}: SelectBookShare) => ({
  ...s,
  protection: passwordHash ? ("password" as const) : ("open" as const),
  expired: isExpired(s),
});

const serializeClaim = (c: SelectPaymentClaim) => ({
  id: c.id,
  bookId: c.bookId,
  amount: c.amount,
  payerName: c.payerName,
  reference: c.reference,
  status: c.status,
  createdAt: c.createdAt,
});

const cookieName = (s: SelectBookShare) => `share_${s.id}`;

/** The web always sends both ends of the period together. */
function checkPeriod(b: ShareBody) {
  if (b.fromDate && b.toDate && b.toDate < b.fromDate)
    throw new AppError(400, "The end date is before the start date");
}

async function shareValues(body: ShareBody) {
  return {
    ...(await linkValues(body)),
    ...(body.title !== undefined && { title: body.title?.trim() || null }),
    ...(body.fromDate !== undefined && { fromDate: body.fromDate }),
    ...(body.toDate !== undefined && { toDate: body.toDate }),
    ...(body.attachments && { attachments: body.attachments }),
  };
}

/** Public links to a book (`/s/<token>` on the web) and the "I've paid"
 * reports they collect. Nothing is booked until the owner confirms one. */
class ShareService {
  /* ----- the owner's side ----- */

  async list(userId: number, bookId?: number) {
    const rows = await listQuery(bookId ? "book" : "all").execute({
      userId,
      bookId,
    });
    return rows.map(serialize);
  }

  async create(userId: number, body: CreateShare) {
    const book = await bookService.owned(userId, body.bookId);
    if (!book) throw new AppError(404, "Book not found");
    checkPeriod(body);
    const { bookId, ...rest } = body;
    const values = {
      secret: newShareSecret(),
      ...(await shareValues(rest)),
      userId,
      bookId,
    };
    const [row] = await insertWithToken((token) =>
      db
        .insert(S)
        .values({ ...values, token })
        .returning(),
    );
    return serialize(row!);
  }

  async update(userId: number, id: number, body: ShareBody) {
    checkPeriod(body);
    const [row] = await db
      .update(S)
      .set({ ...(await shareValues(body)), updatedAt: new Date() })
      .where(and(eq(S.id, id), eq(S.userId, userId)))
      .returning();
    if (!row) throw new AppError(404, "Link not found");
    return serialize(row);
  }

  async remove(userId: number, id: number) {
    const [row] = await db
      .delete(S)
      .where(and(eq(S.id, id), eq(S.userId, userId)))
      .returning({ id: S.id });
    if (!row) throw new AppError(404, "Link not found");
  }

  async claims(userId: number, bookId?: number) {
    const rows = await ownerClaimsQuery(bookId ? "book" : "all").execute({
      userId,
      bookId,
    });
    return rows.map(serializeClaim);
  }

  /** Books the reported payment as income in the link's book; returns the
   * confirmation message. */
  async confirmClaim(userId: number, id: number, accountId?: number) {
    const claim = await claimQuery.execute({ id, userId });
    if (!claim) throw new AppError(404, "Payment report not found");
    if (claim.status !== "pending")
      throw new AppError(409, "You already answered this one");
    const [book, account, [category]] = await Promise.all([
      bookService.owned(userId, claim.bookId),
      accountService.resolve(userId, accountId),
      refundCategoryQuery.execute({ userId }),
    ]);
    if (!book) throw new AppError(404, "Book not found");
    if (book.status === "archived")
      throw new AppError(400, `Restore "${book.name}" first`);
    if (!account.ok) throw new AppError(400, account.message);
    if (!category) throw new AppError(400, "Add an income category first");

    const done = await db.transaction(async (tx) => {
      // The status check in the update makes a double tap book it once.
      const [won] = await tx
        .update(C)
        .set({ status: "confirmed", decidedAt: new Date() })
        .where(and(eq(C.id, claim.id), eq(C.status, "pending")))
        .returning({ id: C.id });
      if (!won) return false;
      const [txn] = await tx
        .insert(T)
        .values({
          userId,
          type: "credit",
          amount: claim.amount,
          categoryId: category.id,
          date: today(),
          accountId: account.id,
          bookId: book.id,
          note:
            [
              claim.payerName && `Paid by ${claim.payerName}`,
              claim.reference && `Ref ${claim.reference}`,
            ]
              .filter(Boolean)
              .join(" · ") || "Payment received",
        })
        .returning({ id: T.id });
      await tx
        .update(C)
        .set({ transactionId: txn!.id })
        .where(eq(C.id, claim.id));
      return true;
    });
    if (!done) throw new AppError(409, "You already answered this one");
    return `${formatAmount(claim.amount)} recorded as received in ${book.name}`;
  }

  async dismissClaim(userId: number, id: number) {
    const [row] = await db
      .update(C)
      .set({ status: "dismissed", decidedAt: new Date() })
      .where(and(eq(C.id, id), eq(C.userId, userId), eq(C.status, "pending")))
      .returning({ id: C.id });
    if (!row) throw new AppError(404, "Payment report not found");
  }

  /* ----- what anyone holding the link sees ----- */

  /** A link with its book, or undefined when it is unknown or expired. An
   * archived book's links keep working: the history is still there. */
  async find(token: string) {
    const [row] = await findQuery.execute({ token });
    if (!row || isExpired(row.share)) return undefined;
    return row;
  }

  /** The link (404 when unknown, expired or this IP is locked out). */
  async #found(token: string, ip: string) {
    const found = await lookupFrom(ip, () => this.find(token));
    if (!found) throw new AppError(404, LINK_NOT_FOUND);
    return found;
  }

  /** The link, once its password was entered on this browser. */
  async #opened(token: string, ip: string, cookies: CookieReader) {
    const found = await this.#found(token, ip);
    if (!isUnlocked(found.share, cookies(cookieName(found.share))))
      throw new AppError(401, LOCKED);
    return found;
  }

  #pendingClaims(shareId: number) {
    return pendingClaimsQuery.execute({ shareId });
  }

  async view(
    token: string,
    ip: string,
    cookies: CookieReader,
    viewerId?: number,
  ) {
    const { share, book } = await this.#found(token, ip);
    const owner = await userCacheService.get(share.userId);
    const ownerName = owner?.name ?? "Someone";
    if (!isUnlocked(share, cookies(cookieName(share))))
      return { locked: true as const, ownerName };
    // The owner previewing their own link isn't a view.
    if (viewerId !== share.userId) this.#recordView(share);
    return {
      locked: false as const,
      ownerName,
      book: {
        // The link's own title hides the book's real name.
        name: share.title ?? book.name,
        icon: book.icon,
        color: book.color,
        totals: book.totals,
      },
      message: share.message,
      fromDate: share.fromDate,
      toDate: share.toDate,
      attachments: share.attachments,
      upi: share.upiId
        ? {
            id: share.upiId,
            payeeName: share.payeeName ?? ownerName,
            button: share.payButton,
          }
        : null,
      /** "I've paid" reports the owner hasn't answered yet. */
      pendingClaims: await this.#pendingClaims(share.id),
      ...(await this.#entries(share, book)),
    };
  }

  /** Checks the password; returns the unlock cookie to set. */
  async unlock(token: string, ip: string, password: string) {
    const key = `share-unlock:${token}:${ip}`;
    unlockAttempt(key);
    const { share } = await this.#found(token, ip);
    await checkSharePassword(share, password);
    rateLimitService.reset(key);
    return { name: cookieName(share), value: shareCookieValue(share) };
  }

  /** "I've paid": only a report for the owner to confirm. Returns the message. */
  async reportPayment(
    token: string,
    ip: string,
    cookies: CookieReader,
    body: PaymentClaim,
  ) {
    const { share, book } = await this.#opened(token, ip, cookies);
    claimAttempt(
      `share-claim:${share.id}:${ip}`,
      (await this.#pendingClaims(share.id)).length,
    );
    const [claim] = await db
      .insert(C)
      .values({
        userId: share.userId,
        bookId: share.bookId,
        shareId: share.id,
        amount: body.amount,
        payerName: body.payerName?.trim() || null,
        reference: body.reference?.trim() || null,
      })
      .returning({ id: C.id });
    deliver({
      userId: share.userId,
      kind: "payment",
      title: `${body.payerName?.trim() || "Someone"} says they paid you`,
      body: `${formatAmount(body.amount)} for ${book.name} · confirm it to record it`,
      url: `/books/${share.bookId}`,
      dedupeKey: `payment-claim:${claim!.id}`,
    }).catch(console.error);
    const owner = await userCacheService.get(share.userId);
    return `Sent. ${owner?.name ?? "The owner"} will confirm once they see the money.`;
  }

  /** The listed entries as CSV; `categories` (`1,2`) keeps only that spending. */
  async csv(
    token: string,
    ip: string,
    cookies: CookieReader,
    categories?: string,
  ) {
    const { share, book } = await this.#opened(token, ip, cookies);
    const { items } = await this.#entries(share, book);
    const picked = new Set(
      (categories ?? "")
        .split(",")
        .map(Number)
        .filter((n) => Number.isInteger(n) && n > 0),
    );
    const shown = picked.size
      ? items.filter((i) => i.type === "debit" && picked.has(i.category.id))
      : items;
    const lines = shown.map((i) =>
      [
        i.date,
        i.type === "debit" ? "Spent" : "Received",
        i.category.name,
        i.note,
        (i.amount / 100).toFixed(2),
      ]
        .map(csvEscape)
        .join(","),
    );
    return {
      fileName: `${safeFileName(share.title ?? book.name)}-expenses.csv`,
      body: ["Date,Type,Category,Note,Amount (INR)", ...lines].join("\n"),
    };
  }

  /** An attachment of an entry this link shows (when it shows files). */
  async file(token: string, ip: string, cookies: CookieReader, id: number) {
    const { share, book } = await this.#opened(token, ip, cookies);
    const file =
      share.attachments === "shown"
        ? await fileQuery.execute({ id, userId: share.userId })
        : undefined;
    if (
      !file?.transactionId ||
      !(await this.#showsTransaction(share, book, file.transactionId))
    )
      throw new AppError(404, "File not found");
    return storageService.serve(file.key, file);
  }

  async #entries(share: SelectBookShare, book: SelectBook) {
    const args = visibleArgs(share);
    const [rows, [sums], monthRows] = await Promise.all([
      entryRowsQuery(share, book).execute(args),
      sumsQuery(share, book).execute(args),
      monthRowsQuery(share, book).execute(args),
    ]);
    const items = rows.slice(0, SHARE_ROW_LIMIT);
    const files =
      share.attachments === "shown"
        ? await attachmentService.byTransaction(items.map((i) => i.id))
        : new Map();
    const spent = amountOf(sums?.spent);
    const received = amountOf(sums?.received);
    return {
      months: monthBreakdown(monthRows),
      items: items.map((i) => ({
        ...i,
        amount: amountOf(i.amount),
        attachments: (files.get(i.id) ?? []) as {
          id: number;
          fileName: string;
          contentType: string;
          size: number;
        }[],
      })),
      truncated: rows.length > SHARE_ROW_LIMIT,
      totals: {
        count: sums?.count ?? 0,
        spent,
        received,
        /** Still to be paid back; null when the book isn't kept separately. */
        due: book.totals === "separate" ? spent - received : null,
      },
    };
  }

  async #showsTransaction(
    share: SelectBookShare,
    book: SelectBook,
    transactionId: number,
  ) {
    const [row] = await showsTransactionQuery(share, book).execute({
      ...visibleArgs(share),
      transactionId,
    });
    return !!row;
  }

  #recordView(share: SelectBookShare) {
    recordViewQuery
      .execute({ id: share.id, updatedAt: share.updatedAt })
      .catch(console.error);
  }
}

export const shareService = new ShareService();
