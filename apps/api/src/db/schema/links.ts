import { sql } from "drizzle-orm";
import { index, snakeCase } from "drizzle-orm/pg-core";

import {
  paymentClaimStatusEnum,
  shareAttachmentModeEnum,
  shareParticipantModeEnum,
  sharePayButtonModeEnum,
} from "./enums";
import { transactionsTable } from "./ledger";
import { booksTable } from "./recurring";
import { peopleTable, settlementsTable } from "./splits";
import { usersTable } from "./users";

export const bookSharesTable = snakeCase.table(
  "book_shares",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    bookId: pg
      .integer()
      .notNull()
      .references(() => booksTable.id, { onDelete: "cascade" }),
    token: pg.text().notNull().unique(),
    title: pg.text(),
    message: pg.text(),
    fromDate: pg.date({ mode: "string" }),
    toDate: pg.date({ mode: "string" }),
    expiresOn: pg.date({ mode: "string" }),
    passwordHash: pg.text(),
    // Signs the unlock cookie; replaced whenever the password changes, which locks every browser again.
    secret: pg.text().notNull(),
    upiId: pg.text(),
    payeeName: pg.text(),
    payButton: sharePayButtonModeEnum().notNull().default("hidden"),
    attachments: shareAttachmentModeEnum().notNull().default("hidden"),
    viewCount: pg.integer().notNull().default(0),
    lastViewedAt: pg.timestamp({ withTimezone: true }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: pg
      .timestamp({ withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  }),
  (t) => [
    index("book_shares_book_idx").on(t.bookId),
    index("book_shares_user_idx").on(t.userId),
  ],
);

export type SelectBookShare = typeof bookSharesTable.$inferSelect;

export const paymentClaimsTable = snakeCase.table(
  "payment_claims",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    bookId: pg
      .integer()
      .notNull()
      .references(() => booksTable.id, { onDelete: "cascade" }),
    shareId: pg
      .integer()
      .references(() => bookSharesTable.id, { onDelete: "set null" }),
    amount: pg.bigint({ mode: "number" }).notNull(),
    payerName: pg.text(),
    reference: pg.text(),
    status: paymentClaimStatusEnum().notNull().default("pending"),
    decidedAt: pg.timestamp({ withTimezone: true }),
    transactionId: pg
      .integer()
      .references(() => transactionsTable.id, { onDelete: "set null" }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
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

export const personSharesTable = snakeCase.table(
  "person_shares",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    personId: pg
      .integer()
      .notNull()
      .references(() => peopleTable.id, { onDelete: "cascade" }),
    token: pg.text().notNull().unique(),
    message: pg.text(),
    expiresOn: pg.date({ mode: "string" }),
    passwordHash: pg.text(),
    // Signs the unlock cookie; replaced whenever the password changes.
    secret: pg.text().notNull(),
    upiId: pg.text(),
    payeeName: pg.text(),
    payButton: sharePayButtonModeEnum().notNull().default("hidden"),
    participants: shareParticipantModeEnum().notNull().default("shown"),
    viewCount: pg.integer().notNull().default(0),
    lastViewedAt: pg.timestamp({ withTimezone: true }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: pg
      .timestamp({ withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  }),
  (t) => [
    index("person_shares_person_idx").on(t.personId),
    index("person_shares_user_idx").on(t.userId),
  ],
);

export type SelectPersonShare = typeof personSharesTable.$inferSelect;

export const settlementClaimsTable = snakeCase.table(
  "settlement_claims",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    personId: pg
      .integer()
      .notNull()
      .references(() => peopleTable.id, { onDelete: "cascade" }),
    shareId: pg
      .integer()
      .references(() => personSharesTable.id, { onDelete: "set null" }),
    amount: pg.bigint({ mode: "number" }).notNull(),
    reference: pg.text(),
    note: pg.text(),
    status: paymentClaimStatusEnum().notNull().default("pending"),
    decidedAt: pg.timestamp({ withTimezone: true }),
    settlementId: pg
      .integer()
      .references(() => settlementsTable.id, { onDelete: "set null" }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    index("settlement_claims_person_pending_idx")
      .on(t.personId)
      .where(sql`${t.status} = 'pending'`),
    index("settlement_claims_person_idx").on(t.personId),
    index("settlement_claims_user_idx").on(t.userId),
    index("settlement_claims_share_idx")
      .on(t.shareId)
      .where(sql`${t.shareId} is not null`),
    index("settlement_claims_settlement_idx")
      .on(t.settlementId)
      .where(sql`${t.settlementId} is not null`),
  ],
);

export type SelectSettlementClaim = typeof settlementClaimsTable.$inferSelect;
