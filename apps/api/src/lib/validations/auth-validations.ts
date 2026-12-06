import { t } from "elysia";
import { USERNAME_PATTERN } from "$/lib/services/username-service";

export const tEmail = t.String({ format: "email", maxLength: 254 });
export const tPassword = t.String({ minLength: 8, maxLength: 128 });
export const tUsername = t.String({ pattern: USERNAME_PATTERN });
const tOtp = t.String({ pattern: "^[0-9]{6}$" });

export const UsernameQuerySchema = t.Object({
  username: t.String({ maxLength: 40 }),
});
export const SendRegisterOtpSchema = t.Object({
  email: tEmail,
  username: tUsername,
});
export const RegisterSchema = t.Object({
  name: t.String({ minLength: 2, maxLength: 80 }),
  username: tUsername,
  email: tEmail,
  password: tPassword,
  /** Required only while REGISTRATION_OTP_REQUIRED is on. */
  otp: t.Optional(tOtp),
});
/** `email` takes an email or a username (`@` ⇒ email). */
export const LoginSchema = t.Object({
  email: t.String({ minLength: 3 }),
  password: t.String({ minLength: 1 }),
});
export const PasskeyLoginSchema = t.Object({
  challengeId: t.String({ maxLength: 64 }),
  // Opaque WebAuthn payload: the library does the real validation.
  credential: t.Any(),
});
export const ForgotPasswordSchema = t.Object({ email: tEmail });
export const ResetPasswordSchema = t.Object({
  email: tEmail,
  otp: tOtp,
  password: tPassword,
});

export type Register = typeof RegisterSchema.static;
export type ResetPassword = typeof ResetPasswordSchema.static;
