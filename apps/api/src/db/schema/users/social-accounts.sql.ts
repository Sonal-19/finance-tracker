import { pgEnum, snakeCase, unique } from "drizzle-orm/pg-core";

import { usersTable } from "./users.sql";

export const socialProviders = ["apple", "google"] as const;
export type SocialProvider = (typeof socialProviders)[number];
export const socialProviderEnum = pgEnum("social_provider", socialProviders);

/**
 * An Apple or Google account a user signs in with: at most one per provider,
 * and one Apple/Google account opens one SpentOwl account. `subject` is the
 * provider's own id for the person (the ID token's `sub`), the only thing
 * sign-in matches on: an email can change hands, a subject can't.
 */
export const socialAccountsTable = snakeCase.table(
  "social_accounts",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    provider: socialProviderEnum().notNull(),
    subject: pg.text().notNull(),
    /** As the provider gave it when linked; only shown in Settings. */
    email: pg.text(),
    /** Apple only: revoked when the link or the account is deleted, which
     * App Review asks for. `client_id` is the one it was issued to (the app
     * or the website), needed to revoke it. */
    refreshToken: pg.text(),
    clientId: pg.text(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    lastUsedAt: pg.timestamp({ withTimezone: true }),
  }),
  (t) => [
    unique("social_accounts_provider_subject_uq").on(t.provider, t.subject),
    // Also the foreign key's index.
    unique("social_accounts_user_provider_uq").on(t.userId, t.provider),
  ],
);

export type SelectSocialAccount = typeof socialAccountsTable.$inferSelect;
