import { sql } from "drizzle-orm";
import { index, pgEnum, snakeCase } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";
import { bookSharesTable } from "./book-shares.sql";
import { booksTable } from "./books.sql";
import { transactionsTable } from "./transactions.sql";

/** `pending` until the book's owner confirms (books the money) or dismisses it. */
export const paymentClaimStatuses = [
  "pending",
  "confirmed",
  "dismissed",
] as const;
export type PaymentClaimStatus = (typeof paymentClaimStatuses)[number];
export const paymentClaimStatusEnum = pgEnum(
  "payment_claim_status",
  paymentClaimStatuses,
);

/**
 * "I've paid", pressed by someone on a share link. It is only what they
 * say: nothing is booked until the owner confirms it, which creates the
 * credit transaction in the book.
 */
export const paymentClaimsTable = snakeCase.table(
  "payment_claims",
  (pg) => ({
    id: pg.serial().primaryKey(),
    /** The book's owner, who decides on it. */
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    bookId: pg
      .integer()
      .notNull()
      .references(() => booksTable.id, { onDelete: "cascade" }),
    /** The link it came through; null once that link is deleted. */
    shareId: pg
      .integer()
      .references(() => bookSharesTable.id, { onDelete: "set null" }),
    amount: pg.bigint({ mode: "number" }).notNull(),
    payerName: pg.text(),
    /** UPI reference / UTR, as typed by the payer. */
    reference: pg.text(),
    status: paymentClaimStatusEnum().notNull().default("pending"),
    /** When `status` left `pending`. */
    decidedAt: pg.timestamp({ withTimezone: true }),
    /** The credit booked on confirming. */
    transactionId: pg
      .integer()
      .references(() => transactionsTable.id, { onDelete: "set null" }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    // What the owner is asked about, per book (also the books list's count).
    index("payment_claims_book_pending_idx")
      .on(t.bookId)
      .where(sql`${t.status} = 'pending'`),
    index("payment_claims_book_idx").on(t.bookId),
    index("payment_claims_user_idx").on(t.userId),
    index("payment_claims_share_idx")
      .on(t.shareId)
      .where(sql`${t.shareId} is not null`),
    index("payment_claims_transaction_idx")
      .on(t.transactionId)
      .where(sql`${t.transactionId} is not null`),
  ],
);

export type SelectPaymentClaim = typeof paymentClaimsTable.$inferSelect;
