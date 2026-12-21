import { sql } from "drizzle-orm";
import { index, snakeCase } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";
import { paymentClaimStatusEnum } from "./payment-claims.sql";
import { peopleTable } from "./people.sql";
import { personSharesTable } from "./person-shares.sql";
import { settlementsTable } from "./settlements.sql";

/**
 * "I've paid you back", pressed on a person's link. Only what they say:
 * nothing changes until the user confirms, which records a settlement.
 */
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
    /** The link it came through; null once that link is deleted. */
    shareId: pg
      .integer()
      .references(() => personSharesTable.id, { onDelete: "set null" }),
    amount: pg.bigint({ mode: "number" }).notNull(),
    /** UPI reference / UTR, as typed by the payer. */
    reference: pg.text(),
    note: pg.text(),
    status: paymentClaimStatusEnum().notNull().default("pending"),
    decidedAt: pg.timestamp({ withTimezone: true }),
    /** The settlement recorded on confirming. */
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
