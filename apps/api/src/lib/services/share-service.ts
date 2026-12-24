import { db } from "$/db";
import {
  bookSharesTable as S,
  paymentClaimsTable as C,
  type SelectBook,
  type SelectBookShare,
  transactionsTable as T,
} from "$/db/schema";
import { AppError } from "$/lib/errors";
import { csvEscape } from "$/lib/utils";
import { amountOf, formatAmount } from "$/lib/utils/money";
import { today } from "$/lib/utils/period";
import type {
  CreateShare,
  PaymentClaim,
  ShareBody,
} from "$/lib/validations/share-validations";
import { and, eq } from "drizzle-orm";

import { accountService } from "./account-service";
import { attachmentService } from "./attachment-service";
import { bookService } from "./book-service";
import { rateLimitService } from "./rate-limit-service";
import { deliver } from "./reminder-delivery";
import {
  checkSharePassword,
  claimAttempt,
  type CookieReader,
  insertWithToken,
  isExpired,
  isUnlocked,
  LINK_NOT_FOUND,
  linkValues,
  LOCKED,
  lookupFrom,
  newShareSecret,
  safeFileName,
  shareCookieValue,
  unlockAttempt,
} from "./share-link";
import {
  claimQuery,
  entryRowsQuery,
  fileQuery,
  findQuery,
  listQuery,
  monthBreakdown,
  monthRowsQuery,
  ownerClaimsQuery,
  pendingClaimsQuery,
  recordViewQuery,
  refundCategoryQuery,
  serialize,
  serializeClaim,
  SHARE_ROW_LIMIT,
  showsTransactionQuery,
  sumsQuery,
  visibleArgs,
} from "./share-queries";
import { storageService } from "./storage-service";
import { userCacheService } from "./user-cache-service";

const cookieName = (s: SelectBookShare) => `share_${s.id}`;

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

class ShareService {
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

  async find(token: string) {
    const [row] = await findQuery.execute({ token });
    if (!row || isExpired(row.share)) return undefined;
    return row;
  }

  async #found(token: string, ip: string) {
    const found = await lookupFrom(ip, () => this.find(token));
    if (!found) throw new AppError(404, LINK_NOT_FOUND);
    return found;
  }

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
    if (viewerId !== share.userId) this.#recordView(share);
    return {
      locked: false as const,
      ownerName,
      book: {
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
      pendingClaims: await this.#pendingClaims(share.id),
      ...(await this.#entries(share, book)),
    };
  }

  async unlock(token: string, ip: string, password: string) {
    const key = `share-unlock:${token}:${ip}`;
    unlockAttempt(key);
    const { share } = await this.#found(token, ip);
    await checkSharePassword(share, password);
    rateLimitService.reset(key);
    return { name: cookieName(share), value: shareCookieValue(share) };
  }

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
