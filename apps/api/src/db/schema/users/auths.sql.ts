import type { AppInfo } from "$/lib/utils/device";
import { sql } from "drizzle-orm";
import { index, pgEnum, snakeCase } from "drizzle-orm/pg-core";

import { usersTable } from "./users.sql";

/**
 * Opaque session token table backing CoreAuthService. Tokens are random
 * strings (not JWTs) - the in-memory cache in CoreAuthService is the fast
 * path, this table is the source of truth loaded at boot.
 */
export const authStates = ["active", "revoked", "expired"] as const;
export type AuthState = (typeof authStates)[number];
export const authStateEnum = pgEnum("auth_state", authStates);

export const authsTable = snakeCase.table(
  "auths",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    token: pg.text().unique().notNull(),
    state: authStateEnum().notNull().default("active"),
    device: pg.text().notNull().default("unknown"),
    ip: pg.text(),
    /** `app`: the native app's platform/version/build at sign-in. */
    details: pg.jsonb().$type<{ userAgent?: string; app?: AppInfo }>(),
    expiresAt: pg.timestamp({ withTimezone: true }).notNull(),
    /** Last request seen, moved with the rolling expiry (so at most hourly);
     * null = not used since sign-in. */
    lastSeenAt: pg.timestamp({ withTimezone: true }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    index("auths_user_idx").on(t.userId),
    // Boot loads only live sessions; revoked/expired rows pile up over time.
    index("auths_active_idx")
      .on(t.expiresAt)
      .where(sql`${t.state} = 'active'`),
  ],
);

export type InsertAuth = typeof authsTable.$inferInsert;
export type SelectAuth = typeof authsTable.$inferSelect;
