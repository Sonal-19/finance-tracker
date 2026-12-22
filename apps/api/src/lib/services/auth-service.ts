import { db } from "$/db";
import { p } from "$/db/prepared";
import { type SelectUser, usersTable } from "$/db/schema";
import { AppError, isUniqueViolation } from "$/lib/errors";
import { normalizeEmail } from "$/lib/utils";
import { sceneFor } from "$/lib/utils/festivals";
import { today } from "$/lib/utils/period";
import { resolveShortcuts } from "$/lib/utils/shortcuts";
import type {
  Register,
  ResetPassword,
} from "$/lib/validations/auth-validations";
import type {
  SocialProof,
  StartSocial,
} from "$/lib/validations/social-validations";
import { eq } from "drizzle-orm";

import { coreAuthService } from "./core-auth-service";
import { otpService } from "./otp-service";
import { passkeyService } from "./passkey-service";
import { rateLimitService } from "./rate-limit-service";
import { socialAuthService } from "./social-auth-service";
import { systemConfigService } from "./system-config-service";
import { userCacheService } from "./user-cache-service";
import { createUser } from "./user-service";
import {
  normalizeUsername,
  usernameService,
  validateUsername,
} from "./username-service";

const LOGIN_LIMIT = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const PASSKEY_LIMIT = 30;
const SOCIAL_LIMIT = 60;
const HOUR = 3_600_000;

const SUSPENDED = "This account is suspended. Contact the admin.";
const SIGNUPS_CLOSED = "New sign-ups are closed right now";
const EMAIL_TAKEN = "An account with this email already exists";
const TOO_MANY = "Too many requests. Try again later.";
const TOO_MANY_SIGN_INS = "Too many attempts. Try again in 15 minutes.";

const byEmailQuery = db.query.usersTable
  .findFirst({ where: { email: p("email") } })
  .prepare("auth_user_by_email");
const byIdQuery = db.query.usersTable
  .findFirst({ where: { id: p("id") } })
  .prepare("auth_user_by_id");
const byUsernameQuery = db.query.usersTable
  .findFirst({ where: { username: p("username") } })
  .prepare("auth_user_by_username");

const authConfig = () => systemConfigService.SYSTEM_CONFIG.AUTH;

/** Counts one call per key; throws 429 with `message` past the limit. */
function limit(key: string, max: number, windowMs: number, message: string) {
  if (!rateLimitService.hit(key, max, windowMs))
    throw new AppError(429, message);
}

/** Sign-up, password and passkey login, password reset. Sessions are issued
 * by the controller (`signIn`), since they set the cookie. */
class AuthService {
  findByEmail(email: string) {
    return byEmailQuery.execute({ email });
  }

  /** `@` means email; otherwise the username cache resolves the user id. A
   * cache miss checks the table too: users made outside this process (e.g.
   * `db:create-admin`) aren't in the cache until the next boot. */
  async findByLogin(login: string) {
    if (login.includes("@")) return this.findByEmail(normalizeEmail(login));
    const username = normalizeUsername(login);
    const id = usernameService.findUserId(username);
    if (id !== null) return byIdQuery.execute({ id });
    const user = await byUsernameQuery.execute({ username });
    if (user) usernameService.set(user.id, user.username);
    return user;
  }

  /** The slice of SYSTEM_CONFIG the logged-out pages and app shell need. */
  publicConfig() {
    const config = systemConfigService.SYSTEM_CONFIG;
    const { AUTH, NOTICE, SHORTCUTS, THEME } = config;
    return {
      registrationEnabled: AUTH.REGISTRATION_ENABLED,
      registrationOtpRequired: AUTH.REGISTRATION_OTP_REQUIRED,
      passkeyLoginEnabled: AUTH.PASSKEY_LOGIN_ENABLED,
      social: socialAuthService.publicConfig(),
      notice: NOTICE.ENABLED && NOTICE.MESSAGE.trim() ? NOTICE.MESSAGE : null,
      /** The admin's default keyboard shortcuts (users override their own). */
      shortcuts: resolveShortcuts(SHORTCUTS.DEFAULTS, null),
      /** The admin's colours (users override their own). */
      theme: THEME,
      /** The festival scene the dashboard plays today, or null. */
      scene: sceneFor(config, today()),
    };
  }

  usernameAvailable(raw: string, ip: string) {
    limit(
      `username:${ip}`,
      60,
      60_000,
      "Too many requests. Try again shortly.",
    );
    const username = normalizeUsername(raw);
    const invalid = validateUsername(username);
    if (invalid) return { available: false, reason: invalid };
    return usernameService.isTaken(username)
      ? { available: false, reason: "That username is taken" }
      : { available: true, reason: null };
  }

  /** A free, valid username and an unused email, normalised. */
  async #checkNew(rawEmail: string, rawUsername: string) {
    const email = normalizeEmail(rawEmail);
    const username = normalizeUsername(rawUsername);
    const invalid = validateUsername(username);
    if (invalid) throw new AppError(400, invalid);
    if (usernameService.isTaken(username))
      throw new AppError(409, "That username is taken");
    if (await this.findByEmail(email)) throw new AppError(409, EMAIL_TAKEN);
    return { email, username };
  }

  /** Step 1 of sign-up when REGISTRATION_OTP_REQUIRED is on; returns the email. */
  async sendRegisterOtp(rawEmail: string, rawUsername: string, ip: string) {
    if (!authConfig().REGISTRATION_ENABLED)
      throw new AppError(403, SIGNUPS_CLOSED);
    if (!authConfig().REGISTRATION_OTP_REQUIRED)
      throw new AppError(400, "Email verification isn't required");
    limit(`otp:${ip}`, 10, HOUR, TOO_MANY);
    const { email } = await this.#checkNew(rawEmail, rawUsername);
    const res = await otpService.send(email, "register");
    if (!res.ok)
      throw res.reason === "cooldown"
        ? new AppError(429, `Please wait ${res.retryInSec}s before resending`)
        : new AppError(502, "Could not send the email, try again");
    return email;
  }

  async register(body: Register, ip: string) {
    if (!authConfig().REGISTRATION_ENABLED)
      throw new AppError(403, SIGNUPS_CLOSED);
    // Caps sign-ups per IP whether or not an email code is required.
    limit(`register:${ip}`, 10, HOUR, TOO_MANY);
    const { email, username } = await this.#checkNew(body.email, body.username);
    if (authConfig().REGISTRATION_OTP_REQUIRED) {
      if (!body.otp)
        throw new AppError(400, "Enter the code sent to your email");
      const check = await otpService.verify(email, "register", body.otp);
      if (!check.ok) throw new AppError(400, check.message);
    }
    try {
      return await createUser({
        name: body.name.trim(),
        email,
        username,
        password: body.password,
      });
    } catch (e) {
      // Lost a race the cache couldn't see: the unique index decides.
      if (isUniqueViolation(e))
        throw new AppError(409, "That username or email is already taken");
      throw e;
    }
  }

  async login(login: string, password: string, ip: string) {
    const key = `login:${ip}`;
    limit(
      key,
      LOGIN_LIMIT,
      LOGIN_WINDOW_MS,
      "Too many login attempts. Try again in 15 minutes.",
    );
    const user = await this.findByLogin(login.trim());
    const valid =
      user?.passwordHash &&
      (await Bun.password.verify(password, user.passwordHash));
    if (!user || !valid)
      throw new AppError(403, "Invalid email/username or password");
    rateLimitService.reset(key);
    return this.#active(user);
  }

  passkeyOptions(ip: string) {
    limit(`passkey:${ip}`, PASSKEY_LIMIT, LOGIN_WINDOW_MS, TOO_MANY_SIGN_INS);
    return passkeyService.loginOptions();
  }

  async passkeyLogin(challengeId: string, credential: unknown) {
    const userId = await passkeyService.login(challengeId, credential);
    const user = await byIdQuery.execute({ id: userId });
    if (!user) throw new AppError(403, "This passkey isn't recognised");
    return this.#active(user);
  }

  /** Before a phone's Apple / Google sheet. */
  socialNonce(ip: string) {
    this.#limitSocial(ip);
    return socialAuthService.nonce();
  }

  /** Before the Apple / Google page (website, Apple on Android). */
  socialStart(body: StartSocial, ip: string) {
    this.#limitSocial(ip);
    return socialAuthService.start(body);
  }

  /** Signs in, signs up, or asks to link first. */
  async socialSignIn(proof: SocialProof, ip: string) {
    this.#limitSocial(ip);
    const res = await socialAuthService.signIn(proof);
    if (res.status !== "needs_link") this.#active(res.user);
    return res;
  }

  /** One attempt is two calls (nonce or start, then the sign-in). */
  #limitSocial(ip: string) {
    limit(`social:${ip}`, SOCIAL_LIMIT, LOGIN_WINDOW_MS, TOO_MANY_SIGN_INS);
  }

  #active(user: SelectUser) {
    if (user.status === "suspended") throw new AppError(403, SUSPENDED);
    return user;
  }

  /** Same answer whether or not the account exists (no email enumeration). */
  async forgotPassword(rawEmail: string, ip: string) {
    limit(`otp:${ip}`, 10, HOUR, TOO_MANY);
    const email = normalizeEmail(rawEmail);
    if (await this.findByEmail(email)) {
      const res = await otpService.send(email, "reset_password");
      if (!res.ok && res.reason === "cooldown")
        throw new AppError(
          429,
          `Please wait ${res.retryInSec}s before resending`,
        );
    }
    return email;
  }

  async resetPassword(body: ResetPassword) {
    const email = normalizeEmail(body.email);
    const user = await this.findByEmail(email);
    if (!user) throw new AppError(400, "Incorrect code");
    const check = await otpService.verify(email, "reset_password", body.otp);
    if (!check.ok) throw new AppError(400, check.message);
    await this.setPassword(user.id, body.password);
    await coreAuthService.revokeAllForUser(user.id);
  }

  logout(token: string | undefined) {
    return token ? coreAuthService.revokeToken(token) : undefined;
  }

  /** Stores a new password hash (the caller decides which sessions end). */
  async setPassword(userId: number, password: string) {
    await db
      .update(usersTable)
      .set({ passwordHash: await Bun.password.hash(password) })
      .where(eq(usersTable.id, userId));
    userCacheService.invalidate(userId);
  }
}

export const authService = new AuthService();
