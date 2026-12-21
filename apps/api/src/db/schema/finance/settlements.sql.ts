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
