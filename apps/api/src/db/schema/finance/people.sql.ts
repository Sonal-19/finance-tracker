import { sql } from "drizzle-orm";
import { index, pgEnum, snakeCase, unique } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";

/** People the user splits money with. They don't need an account. */
export const personRelations = ["friend", "office", "family", "other"] as const;
export type Relation = (typeof personRelations)[number];
export const relationEnum = pgEnum("relation", personRelations);

/** What happens to a new bill this (tagged) person adds with the user on it:
 * `trusted` = counts at once, share booked as an expense; `agree` = counts only
 * once the user agrees. */
export const splitModes = ["trusted", "agree"] as const;
export type SplitMode = (typeof splitModes)[number];
export const splitModeEnum = pgEnum("split_mode", splitModes);

export const peopleTable = snakeCase.table(
  "people",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    name: pg.text().notNull(),
    phone: pg.text(),
    email: pg.text(),
    relation: relationEnum().notNull().default("friend"),
    /** Set when this person was tagged by @username: the real account whose
     * books mirror their share. */
    linkedUserId: pg
      .integer()
      .references(() => usersTable.id, { onDelete: "set null" }),
    /** null = never chosen: bills count at once, the expense follows the
     * user's `tagged_expenses`. */
    splitMode: splitModeEnum(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    index("people_user_idx").on(t.userId),
    unique("people_user_linked_unique").on(t.userId, t.linkedUserId),
    // "Shared with me" starts from the tagged user's id.
    index("people_linked_user_idx")
      .on(t.linkedUserId)
      .where(sql`${t.linkedUserId} is not null`),
  ],
);

export type SelectPerson = typeof peopleTable.$inferSelect;
