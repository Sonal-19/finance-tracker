import { index, pgEnum, snakeCase } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";
import { sharePayButtonModeEnum } from "./book-shares.sql";
import { peopleTable } from "./people.sql";

/** Whether a person's link names the others on each bill and their shares,
 * or only shows the viewer's own share. */
export const shareParticipantModes = ["shown", "hidden"] as const;
export type ShareParticipantMode = (typeof shareParticipantModes)[number];
export const shareParticipantModeEnum = pgEnum(
  "share_participant_mode",
  shareParticipantModes,
);

/**
 * A public, read-only link (`/p/<token>`) for one person the user splits
 * with: every bill they were part of, payments both ways and the balance.
 * They need no account. Deleting the row turns the link off.
 */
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
    /** A line shown to the viewer above the bills. */
    message: pg.text(),
    /** Last day the link works; null = until it is deleted. */
    expiresOn: pg.date({ mode: "string" }),
    /** Null = anyone with the link can open it. */
    passwordHash: pg.text(),
    /** Signs the "unlocked" cookie; replaced whenever the password changes. */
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
