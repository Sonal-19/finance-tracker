import { type AppInfo } from "$/lib/utils/device";
import { sql } from "drizzle-orm";
import {
  index,
  primaryKey,
  snakeCase,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import {
  adminActionTypeEnum,
  adminPermissionEnum,
  apnsEnvironmentEnum,
  authStateEnum,
  otpPurposeEnum,
  pushProviderEnum,
  socialProviderEnum,
  taggedExpenseModeEnum,
  userRoleEnum,
  userStatusEnum,
} from "./enums";

export const usersTable = snakeCase.table(
  "users",
  (pg) => ({
    id: pg.serial().primaryKey(),
    name: pg.text().notNull(),
    email: pg.text().notNull().unique(),
    username: pg.text().notNull().unique(),
    usernameChangedAt: pg.timestamp({
      withTimezone: true,
    }),
    taggedExpenses: taggedExpenseModeEnum().notNull().default("manual"),
    passwordHash: pg.text(),
    role: userRoleEnum().notNull().default("user"),
    masterSince: pg.timestamp({ withTimezone: true }),
    status: userStatusEnum().notNull().default("active"),
    suspendedAt: pg.timestamp({ withTimezone: true }),
    upiId: pg.text(),
    monthlyBudget: pg.bigint({ mode: "number" }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: pg
      .timestamp({ withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  }),
  (t) => [
    uniqueIndex("users_one_master_uq")
      .on(sql`(${t.masterSince} is not null)`)
      .where(sql`${t.masterSince} is not null`),
  ],
);

export type InsertUser = typeof usersTable.$inferInsert;

export type SelectUser = typeof usersTable.$inferSelect;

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
    details: pg.jsonb().$type<{ userAgent?: string; app?: AppInfo }>(),
    expiresAt: pg.timestamp({ withTimezone: true }).notNull(),
    lastSeenAt: pg.timestamp({ withTimezone: true }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    index("auths_user_idx").on(t.userId),
    index("auths_active_idx")
      .on(t.expiresAt)
      .where(sql`${t.state} = 'active'`),
  ],
);

export type InsertAuth = typeof authsTable.$inferInsert;

export type SelectAuth = typeof authsTable.$inferSelect;

// `credential_id` is globally unique: passkey login looks the row up by it alone.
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
    counter: pg.integer().notNull().default(0),
    title: pg.text().notNull(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    lastUsedAt: pg.timestamp({ withTimezone: true }),
  }),
  (t) => [index("passkeys_user_idx").on(t.userId)],
);

export type InsertPasskey = typeof passkeysTable.$inferInsert;

export type SelectPasskey = typeof passkeysTable.$inferSelect;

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
    email: pg.text(),
    refreshToken: pg.text(),
    clientId: pg.text(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    lastUsedAt: pg.timestamp({ withTimezone: true }),
  }),
  (t) => [
    unique("social_accounts_provider_subject_uq").on(t.provider, t.subject),
    unique("social_accounts_user_provider_uq").on(t.userId, t.provider),
  ],
);

export type SelectSocialAccount = typeof socialAccountsTable.$inferSelect;

export const emailOtpsTable = snakeCase.table(
  "email_otps",
  (pg) => ({
    id: pg.serial().primaryKey(),
    email: pg.text().notNull(),
    purpose: otpPurposeEnum().notNull(),
    codeHash: pg.text().notNull(),
    attempts: pg.integer().notNull().default(0),
    expiresAt: pg.timestamp({ withTimezone: true }).notNull(),
    consumedAt: pg.timestamp({ withTimezone: true }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [index("email_otps_email_purpose_idx").on(t.email, t.purpose)],
);

export type SelectEmailOtp = typeof emailOtpsTable.$inferSelect;

export const pushSubscriptionsTable = snakeCase.table(
  "push_subscriptions",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    sessionToken: pg.text(),
    endpoint: pg.text().notNull().unique(),
    p256dh: pg.text().notNull(),
    auth: pg.text().notNull(),
    userAgent: pg.text(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    lastSuccessAt: pg.timestamp({ withTimezone: true }),
  }),
  (t) => [
    index("push_subscriptions_user_idx").on(t.userId),
    index("push_subscriptions_session_idx").on(t.sessionToken),
  ],
);

export const devicePushTokensTable = snakeCase.table(
  "device_push_tokens",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    sessionToken: pg.text().notNull(),
    provider: pushProviderEnum().notNull(),
    token: pg.text().notNull().unique(),
    environment: apnsEnvironmentEnum(),
    appVersion: pg.text(),
    appBuild: pg.integer(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
    lastSuccessAt: pg.timestamp({ withTimezone: true }),
  }),
  (t) => [
    index("device_push_tokens_user_idx").on(t.userId),
    index("device_push_tokens_session_idx").on(t.sessionToken),
  ],
);

export type SelectDevicePushToken = typeof devicePushTokensTable.$inferSelect;

export const userBlocksTable = snakeCase.table(
  "user_blocks",
  (pg) => ({
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    blockedUserId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    primaryKey({ columns: [t.userId, t.blockedUserId] }),
    index("user_blocks_blocked_idx").on(t.blockedUserId),
  ],
);

export const adminGrantsTable = snakeCase.table(
  "admin_grants",
  (pg) => ({
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    permission: adminPermissionEnum().notNull(),
    grantedBy: pg
      .integer()
      .references(() => usersTable.id, { onDelete: "set null" }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    primaryKey({ columns: [t.userId, t.permission] }),
    index("admin_grants_granted_by_idx").on(t.grantedBy),
  ],
);

export const adminActionsTable = snakeCase.table(
  "admin_actions",
  (pg) => ({
    id: pg.serial().primaryKey(),
    adminId: pg.integer().references(() => usersTable.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    targetUserId: pg.integer().references(() => usersTable.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    action: adminActionTypeEnum().notNull(),
    // Never amounts.
    details: pg.jsonb().$type<Record<string, string | number>>(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    index("admin_actions_admin_idx").on(t.adminId),
    index("admin_actions_target_idx").on(t.targetUserId),
    index("admin_actions_created_idx").on(t.createdAt),
  ],
);
