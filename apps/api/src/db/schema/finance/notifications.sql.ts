import { sql } from "drizzle-orm";
import { index, pgEnum, snakeCase, uniqueIndex } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";
import { recurringRulesTable } from "./recurring.sql";
import { remindersTable } from "./reminders.sql";

export const notificationKinds = [
  "recurring",
  "reminder",
  "payment",
  "shared",
  "test",
] as const;
export type NotificationKind = (typeof notificationKinds)[number];
export const notificationKindEnum = pgEnum(
  "notification_kind",
  notificationKinds,
);

/** Every reminder that went out: the in-app inbox (bell), and the record
 * that stops one being sent twice (`dedupe_key`). */
export const notificationsTable = snakeCase.table(
  "notifications",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    kind: notificationKindEnum().notNull(),
    title: pg.text().notNull(),
    body: pg.text().notNull(),
    /** Where a tap goes in the app. */
    url: pg.text().notNull().default("/reminders"),
    recurringId: pg
      .integer()
      .references(() => recurringRulesTable.id, { onDelete: "set null" }),
    reminderId: pg
      .integer()
      .references(() => remindersTable.id, { onDelete: "set null" }),
    /** One per reminder slot, e.g. `rec:12:2026-11-01:2026-10-29`. */
    dedupeKey: pg.text().notNull(),
    readAt: pg.timestamp({ withTimezone: true }),
    /** Removed from the inbox by the user. The row stays (until the 90-day
     * purge) so its `dedupe_key` still stops the slot being sent again. */
    dismissedAt: pg.timestamp({ withTimezone: true }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    uniqueIndex("notifications_dedupe_uq").on(t.userId, t.dedupeKey),
    index("notifications_user_created_idx").on(t.userId, t.createdAt),
    index("notifications_unread_idx")
      .on(t.userId)
      .where(sql`${t.readAt} is null`),
    index("notifications_recurring_idx")
      .on(t.recurringId)
      .where(sql`${t.recurringId} is not null`),
    index("notifications_reminder_idx")
      .on(t.reminderId)
      .where(sql`${t.reminderId} is not null`),
  ],
);
