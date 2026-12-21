import { index, pgEnum, snakeCase } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";
import { booksTable } from "./books.sql";

/** Whether the people opening a share link can open the bills attached to
 * its entries. */
export const shareAttachmentModes = ["hidden", "shown"] as const;
export type ShareAttachmentMode = (typeof shareAttachmentModes)[number];
export const shareAttachmentModeEnum = pgEnum(
  "share_attachment_mode",
  shareAttachmentModes,
);

/** Whether the page also has a button that opens a UPI app on the viewer's
 * phone. Many apps refuse links opened this way, so the QR code is the
 * default and the button is the link maker's choice. */
export const sharePayButtonModes = ["hidden", "shown"] as const;
export type SharePayButtonMode = (typeof sharePayButtonModes)[number];
export const sharePayButtonModeEnum = pgEnum(
  "share_pay_button_mode",
  sharePayButtonModes,
);

/**
 * A public, read-only link to one book's entries (`/s/<token>`), so whoever
 * the money was spent for can review it and pay it back. Deleting the row
 * turns the link off.
 */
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
    /** The unguessable part of the link. */
    token: pg.text().notNull().unique(),
    /** The heading the viewer sees in place of the book's real name;
     * null = the book's name. */
    title: pg.text(),
    /** A line shown to the viewer above the entries. */
    message: pg.text(),
    /** Only entries on or after this date are shown; null = the whole book. */
    fromDate: pg.date({ mode: "string" }),
    /** Only expenses on or before this date are shown; null = up to today.
     * Money received back still counts after it, so the period can be paid
     * off once it has ended. */
    toDate: pg.date({ mode: "string" }),
    /** Last day the link works; null = until it is deleted. */
    expiresOn: pg.date({ mode: "string" }),
    /** Null = anyone with the link can open it. */
    passwordHash: pg.text(),
    /** Signs the "unlocked" cookie. Replaced whenever the password changes,
     * which locks every browser again. */
    secret: pg.text().notNull(),
    /** Where the viewer can pay; null = no payment section. */
    upiId: pg.text(),
    /** Name shown in the UPI app; null = the owner's name. */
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
