import { sql } from "drizzle-orm";
import { index, pgEnum, snakeCase, uniqueIndex } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";
import { peopleTable } from "./people.sql";
import { splitGroupsTable } from "./split-groups.sql";

/** received = person paid the user back; paid = user paid the person. */
export const settlementDirections = ["received", "paid"] as const;
export type SettlementDirection = (typeof settlementDirections)[number];
export const settlementDirectionEnum = pgEnum(
  "settlement_direction",
  settlementDirections,
);

/** "I paid them" to someone on the app is `pending` until they confirm it;
 * only `confirmed` payments count in balances. Money received, and payments to
 * people without an account, are confirmed from the start. */
export const settlementStatuses = ["confirmed", "pending", "rejected"] as const;
export type SettlementStatus = (typeof settlementStatuses)[number];
export const settlementStatusEnum = pgEnum(
  "settlement_status",
  settlementStatuses,
);

export const settlementsTable = snakeCase.table(
  "settlements",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    personId: pg
      .integer()
      .notNull()
      .references(() => peopleTable.id, { onDelete: "restrict" }),
    groupId: pg
      .integer()
      .references(() => splitGroupsTable.id, { onDelete: "set null" }),
    direction: settlementDirectionEnum().notNull(),
    amount: pg.bigint({ mode: "number" }).notNull(),
    date: pg.date({ mode: "string" }).notNull(),
    note: pg.text(),
    status: settlementStatusEnum().notNull().default("confirmed"),
    /** When the other user confirmed or rejected it. */
    decidedAt: pg.timestamp({ withTimezone: true }),
    /** Browser-made id for safe retries (see transactions.client_id). */
    clientId: pg.uuid(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    index("settlements_user_person_idx").on(t.userId, t.personId),
    index("settlements_person_idx").on(t.personId),
    uniqueIndex("settlements_client_uq")
      .on(t.userId, t.clientId)
      .where(sql`${t.clientId} is not null`),
  ],
);
