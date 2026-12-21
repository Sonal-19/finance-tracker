import { index, snakeCase } from "drizzle-orm/pg-core";

import { usersTable } from "./users.sql";

/** A browser that receives Web Push reminders. Tied to the login session it
 * was registered from: logging out removes it, and a 404/410 from the push
 * service (unsubscribed, app uninstalled) deletes it. */
export const pushSubscriptionsTable = snakeCase.table(
  "push_subscriptions",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    /** The session token it was registered with (dropped on logout). */
    sessionToken: pg.text(),
    endpoint: pg.text().notNull().unique(),
    p256dh: pg.text().notNull(),
    auth: pg.text().notNull(),
    userAgent: pg.text(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    /** Last push the service accepted for it. */
    lastSuccessAt: pg.timestamp({ withTimezone: true }),
  }),
  (t) => [
    index("push_subscriptions_user_idx").on(t.userId),
    index("push_subscriptions_session_idx").on(t.sessionToken),
  ],
);
