import { index, pgEnum, snakeCase } from "drizzle-orm/pg-core";

export const otpPurposes = ["register", "reset_password"] as const;
export type OtpPurpose = (typeof otpPurposes)[number];
export const otpPurposeEnum = pgEnum("otp_purpose", otpPurposes);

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
