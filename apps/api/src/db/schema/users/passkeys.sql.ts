import { index, snakeCase } from "drizzle-orm/pg-core";

import { usersTable } from "./users.sql";

/**
 * WebAuthn credentials. A user may hold any number of them (capped by
 * SYSTEM_CONFIG.AUTH.MAX_PASSKEYS_PER_USER). `credential_id` is globally
 * unique because passkey login looks the row up by it alone, before the
 * owning user is known.
 */
export const passkeysTable = snakeCase.table(
  "passkeys",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    credentialId: pg.text().unique().notNull(),
    publicKey: pg.text().notNull(),
    algorithm: pg.text().notNull(),
    transports: pg.jsonb().$type<string[]>().notNull().default([]),
    /** Signature counter (clone detection); stays 0 for synced passkeys. */
    counter: pg.integer().notNull().default(0),
    /** User-chosen label, e.g. "MacBook Touch ID". */
    title: pg.text().notNull(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    lastUsedAt: pg.timestamp({ withTimezone: true }),
  }),
  (t) => [index("passkeys_user_idx").on(t.userId)],
);

export type InsertPasskey = typeof passkeysTable.$inferInsert;
export type SelectPasskey = typeof passkeysTable.$inferSelect;
