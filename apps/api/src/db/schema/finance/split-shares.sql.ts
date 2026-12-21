import { sql } from "drizzle-orm";
import { index, snakeCase } from "drizzle-orm/pg-core";

import { peopleTable } from "./people.sql";
import { splitsTable } from "./splits.sql";

/** Each participant's share. `personId` null = the user. `value` is what was
 * typed for the method (amount for exact, % for percent, count for shares). */
export const splitSharesTable = snakeCase.table(
  "split_shares",
  (pg) => ({
    id: pg.serial().primaryKey(),
    splitId: pg
      .integer()
      .notNull()
      .references(() => splitsTable.id, { onDelete: "cascade" }),
    personId: pg
      .integer()
      .references(() => peopleTable.id, { onDelete: "restrict" }),
    amount: pg.bigint({ mode: "number" }).notNull(),
    value: pg.doublePrecision(),
  }),
  (t) => [
    index("split_shares_split_idx").on(t.splitId),
    index("split_shares_person_idx")
      .on(t.personId)
      .where(sql`${t.personId} is not null`),
  ],
);
