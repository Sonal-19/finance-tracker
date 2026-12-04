import { sql } from "drizzle-orm";
import { index, pgEnum, pgTable } from "drizzle-orm/pg-core";
import type { AppInfo } from "$/lib/utils/device";
import { usersTable } from "./users.sql";

/**
 * Opaque session token table backing CoreAuthService. Tokens are random
 * strings (not JWTs) - the in-memory cache in CoreAuthService is the fast
 * path, this table is the source of truth loaded at boot.
 */
export const authStates = ["active", "revoked", "expired"] as const;
export type AuthState = (typeof authStates)[number];
export const authStateEnum = pgEnum("auth_state", authStates);

export const authsTable = pgTable(
  "auths",
  (pg) => ({
    id: pg.serial("id").primaryKey(),
    userId: pg
      .integer("user_id")
      .notNull()
      .references(() => usersTable.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    token: pg.text("token").unique().notNull(),
    state: authStateEnum("state").notNull().default("active"),
    device: pg.text("device").notNull().default("unknown"),
    ip: pg.text("ip"),
    /** `app`: the native app's platform/version/build at sign-in. */
    details: pg.jsonb("details").$type<{ userAgent?: string; app?: AppInfo }>(),
    expiresAt: pg.timestamp("expires_at", { withTimezone: true }).notNull(),
    /** Last request seen, moved with the rolling expiry (so at most hourly);
     * null = not used since sign-in. */
    lastSeenAt: pg.timestamp("last_seen_at", { withTimezone: true }),
    createdAt: pg
      .timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  }),
  (t) => [
    index("auths_user_idx").on(t.userId),
    // Boot loads only live sessions; revoked/expired rows pile up over time.
    index("auths_active_idx").on(t.expiresAt).where(sql`${t.state} = 'active'`),
  ],
);

export type InsertAuth = typeof authsTable.$inferInsert;
export type SelectAuth = typeof authsTable.$inferSelect;
