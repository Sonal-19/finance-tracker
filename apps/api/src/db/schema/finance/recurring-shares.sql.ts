import { sql } from "drizzle-orm";
import { index, pgEnum, snakeCase, uniqueIndex } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";
import { peopleTable } from "./people.sql";
import { recurringRulesTable } from "./recurring.sql";

/** `pending` = waiting for the tagged user, `accepted` = their own copy of
 * the rule runs (`copy_rule_id`), `declined` = they said no or left. */
export const recurringShareStatuses = [
  "pending",
  "accepted",
  "declined",
] as const;
export type RecurringShareStatus = (typeof recurringShareStatuses)[number];
export const recurringShareStatusEnum = pgEnum(
  "recurring_share_status",
  recurringShareStatuses,
);

/**
 * A recurring rule shared with a tagged person (rent with a flatmate, a
 * family subscription…). Accepting creates a rule in the tagged user's own
 * account for `amount` (their share) that follows the owner's schedule;
 * the owner's edits are copied over and notified (`recurring-share-service`).
 */
export const recurringSharesTable = snakeCase.table(
  "recurring_shares",
  (pg) => ({
    id: pg.serial().primaryKey(),
    ruleId: pg
      .integer()
      .notNull()
      .references(() => recurringRulesTable.id, { onDelete: "cascade" }),
    ownerId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    personId: pg
      .integer()
      .notNull()
      .references(() => peopleTable.id, { onDelete: "cascade" }),
    /** The tagged person's account (people.linked_user_id when shared). */
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    /** Their share per occurrence, smallest INR unit. */
    amount: pg.bigint({ mode: "number" }).notNull(),
    status: recurringShareStatusEnum().notNull().default("pending"),
    /** Their own rule, once accepted. */
    copyRuleId: pg
      .integer()
      .references(() => recurringRulesTable.id, { onDelete: "set null" }),
    decidedAt: pg.timestamp({ withTimezone: true }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: pg
      .timestamp({ withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  }),
  (t) => [
    uniqueIndex("recurring_shares_rule_person_uq").on(t.ruleId, t.personId),
    index("recurring_shares_owner_idx").on(t.ownerId),
    index("recurring_shares_person_idx").on(t.personId),
    index("recurring_shares_user_idx").on(t.userId),
    uniqueIndex("recurring_shares_copy_uq")
      .on(t.copyRuleId)
      .where(sql`${t.copyRuleId} is not null`),
  ],
);
export type SelectRecurringShare = typeof recurringSharesTable.$inferSelect;
