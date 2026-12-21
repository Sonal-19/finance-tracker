import { sql } from "drizzle-orm";
import { index, pgEnum, snakeCase } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";

/** How a custom reminder repeats after its first time. */
export const reminderRepeats = [
  "once",
  "daily",
  "weekly",
  "monthly",
  "yearly",
] as const;
export type ReminderRepeat = (typeof reminderRepeats)[number];
export const reminderRepeatEnum = pgEnum("reminder_repeat", reminderRepeats);

/** `paused` by the user, `done` once a one-off reminder has gone out. */
export const reminderStatuses = ["active", "paused", "done"] as const;
export type ReminderStatus = (typeof reminderStatuses)[number];
export const reminderStatusEnum = pgEnum("reminder_status", reminderStatuses);

/** A reminder the user wrote themself (Reminders tab). */
export const remindersTable = snakeCase.table(
  "reminders",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    title: pg.text().notNull(),
    note: pg.text(),
    /** First time it goes off, `yyyy-MM-dd` + `HH:mm` in APP_TZ. */
    date: pg.date({ mode: "string" }).notNull(),
    time: pg.text().notNull(),
    repeat: reminderRepeatEnum().notNull().default("once"),
    /** The next time it goes off (the scheduler's only input). */
    nextAt: pg.timestamp({ withTimezone: true }).notNull(),
    status: reminderStatusEnum().notNull().default("active"),
    pausedAt: pg.timestamp({ withTimezone: true }),
    doneAt: pg.timestamp({ withTimezone: true }),
    lastSentAt: pg.timestamp({ withTimezone: true }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: pg
      .timestamp({ withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  }),
  (t) => [
    index("reminders_user_idx").on(t.userId),
    // The minute scheduler only reads active reminders that are due.
    index("reminders_due_idx")
      .on(t.nextAt)
      .where(sql`${t.status} = 'active'`),
  ],
);
export type SelectReminder = typeof remindersTable.$inferSelect;
