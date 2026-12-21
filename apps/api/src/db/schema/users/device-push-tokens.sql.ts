import { index, pgEnum, snakeCase } from "drizzle-orm/pg-core";

import { usersTable } from "./users.sql";

/** `apns` = iOS app (token sent straight to Apple), `fcm` = Android app. */
export const pushProviders = ["apns", "fcm"] as const;
export type PushProvider = (typeof pushProviders)[number];
export const pushProviderEnum = pgEnum("push_provider", pushProviders);

/** Which APNs server issued the token: Xcode/dev builds get `sandbox`,
 * TestFlight and App Store builds `production`. */
export const apnsEnvironments = ["sandbox", "production"] as const;
export type ApnsEnvironment = (typeof apnsEnvironments)[number];
export const apnsEnvironmentEnum = pgEnum("apns_environment", apnsEnvironments);

/**
 * A phone running the native app that receives pushes. Like a Web Push
 * subscription, it belongs to the login session it was registered from:
 * ending that session removes it (`dropPush`), and the provider saying the
 * token is gone (uninstalled, expired) deletes it.
 */
export const devicePushTokensTable = snakeCase.table(
  "device_push_tokens",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    /** The session token it was registered with (dropped on logout). */
    sessionToken: pg.text().notNull(),
    provider: pushProviderEnum().notNull(),
    /** APNs device token (hex) or FCM registration token. One device, one row. */
    token: pg.text().notNull().unique(),
    /** APNs only; null for FCM. */
    environment: apnsEnvironmentEnum(),
    appVersion: pg.text(),
    appBuild: pg.integer(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    /** Last push the provider accepted for it. */
    lastSuccessAt: pg.timestamp({ withTimezone: true }),
  }),
  (t) => [
    index("device_push_tokens_user_idx").on(t.userId),
    index("device_push_tokens_session_idx").on(t.sessionToken),
  ],
);

export type SelectDevicePushToken = typeof devicePushTokensTable.$inferSelect;
