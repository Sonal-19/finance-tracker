import { eq } from "drizzle-orm";
import Elysia, { t } from "elysia";
import { db } from "$/db";
import { usersTable } from "$/db/schema";
import { isUniqueViolation } from "$/lib/errors";
import { coreAuthService } from "$/lib/services/core-auth-service";
import { otpService } from "$/lib/services/otp-service";
import { PasskeyError, passkeyService } from "$/lib/services/passkey-service";
import { clientIp, rateLimitService } from "$/lib/services/rate-limit-service";
import {
  publicUser,
  sessionUser,
  startSession,
} from "$/lib/services/session-service";
import { systemConfigService } from "$/lib/services/system-config-service";
import { userCacheService } from "$/lib/services/user-cache-service";
import { createUser } from "$/lib/services/user-service";
import {
  normalizeUsername,
  USERNAME_PATTERN,
  usernameService,
  validateUsername,
} from "$/lib/services/username-service";
import { fail, normalizeEmail, ok } from "$/lib/utils";
import { resolveShortcuts } from "$/lib/utils/shortcuts";
import { authProcessor } from "$/pre-processor";

const LOGIN_LIMIT = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const PASSKEY_LIMIT = 30;

const tEmail = t.String({ format: "email", maxLength: 254 });
const tPassword = t.String({ minLength: 8, maxLength: 128 });
const tUsername = t.String({ pattern: USERNAME_PATTERN });
const tOtp = t.String({ pattern: "^[0-9]{6}$" });

const SUSPENDED = "This account is suspended. Contact the admin.";
const SIGNUPS_CLOSED = "New sign-ups are closed right now";
const registrationOpen = () =>
  systemConfigService.SYSTEM_CONFIG.AUTH.REGISTRATION_ENABLED;
const registrationOtpRequired = () =>
  systemConfigService.SYSTEM_CONFIG.AUTH.REGISTRATION_OTP_REQUIRED;

/** `@` means email; otherwise the username cache resolves the user id. A
 * cache miss checks the table too: users made outside this process (e.g.
 * `db:create-admin`) aren't in the cache until the next boot. */
async function findUserByLogin(login: string) {
  if (login.includes("@")) return findUserByEmail(normalizeEmail(login));
  const username = normalizeUsername(login);
  const id = usernameService.findUserId(username);
  const [user] = await db
    .select()
    .from(usersTable)
    .where(
      id === null ? eq(usersTable.username, username) : eq(usersTable.id, id),
    )
    .limit(1);
  if (user && id === null) usernameService.set(user.id, user.username);
  return user;
}

async function findUserByEmail(email: string) {
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);
  return user;
}

export const authController = new Elysia({
  name: "auth_controller",
  prefix: "/auth",
})
  /** The slice of SYSTEM_CONFIG the logged-out pages and app shell need. */
  .get("/config", () => {
    const { AUTH, NOTICE, SHORTCUTS, THEME } =
      systemConfigService.SYSTEM_CONFIG;
    return ok({
      registrationEnabled: AUTH.REGISTRATION_ENABLED,
      registrationOtpRequired: AUTH.REGISTRATION_OTP_REQUIRED,
      passkeyLoginEnabled: AUTH.PASSKEY_LOGIN_ENABLED,
      notice: NOTICE.ENABLED && NOTICE.MESSAGE.trim() ? NOTICE.MESSAGE : null,
      /** The admin's default keyboard shortcuts (users override their own). */
      shortcuts: resolveShortcuts(SHORTCUTS.DEFAULTS, null),
      /** The admin's colours (users override their own). */
      theme: THEME,
    });
  })
  .get(
    "/username-available",
    ({ query, status, request, server }) => {
      if (
        !rateLimitService.hit(
          `username:${clientIp(request, server)}`,
          60,
          60_000,
        )
      )
        return status(429, fail("Too many requests. Try again shortly."));
      const username = normalizeUsername(query.username);
      const invalid = validateUsername(username);
      if (invalid) return ok({ available: false, reason: invalid });
      return usernameService.isTaken(username)
        ? ok({ available: false, reason: "That username is taken" })
        : ok({ available: true, reason: null });
    },
    { query: t.Object({ username: t.String({ maxLength: 40 }) }) },
  )
  /** Step 1 of sign-up when REGISTRATION_OTP_REQUIRED is on. */
  .post(
    "/register/send-otp",
    async ({ body, status, request, server }) => {
      if (!registrationOpen()) return status(403, fail(SIGNUPS_CLOSED));
      if (!registrationOtpRequired())
        return status(400, fail("Email verification isn't required"));
      if (
        !rateLimitService.hit(`otp:${clientIp(request, server)}`, 10, 3_600_000)
      )
        return status(429, fail("Too many requests. Try again later."));
      const email = normalizeEmail(body.email);
      const username = normalizeUsername(body.username);
      const invalid = validateUsername(username);
      if (invalid) return status(400, fail(invalid));
      if (usernameService.isTaken(username))
        return status(409, fail("That username is taken"));
      if (await findUserByEmail(email))
        return status(409, fail("An account with this email already exists"));
      const res = await otpService.send(email, "register");
      if (!res.ok)
        return res.reason === "cooldown"
          ? status(429, fail(`Please wait ${res.retryInSec}s before resending`))
          : status(502, fail("Could not send the email, try again"));
      return ok({ email }, "Verification code sent to your email");
    },
    { body: t.Object({ email: tEmail, username: tUsername }) },
  )
  .post(
    "/register",
    async ({ body, status, cookie, headers, request, server }) => {
      if (!registrationOpen()) return status(403, fail(SIGNUPS_CLOSED));
      // Caps sign-ups per IP whether or not an email code is required.
      if (
        !rateLimitService.hit(
          `register:${clientIp(request, server)}`,
          10,
          3_600_000,
        )
      )
        return status(429, fail("Too many requests. Try again later."));
      const email = normalizeEmail(body.email);
      const username = normalizeUsername(body.username);
      const invalid = validateUsername(username);
      if (invalid) return status(400, fail(invalid));
      if (usernameService.isTaken(username))
        return status(409, fail("That username is taken"));
      if (await findUserByEmail(email))
        return status(409, fail("An account with this email already exists"));

      if (registrationOtpRequired()) {
        if (!body.otp)
          return status(400, fail("Enter the code sent to your email"));
        const check = await otpService.verify(email, "register", body.otp);
        if (!check.ok) return status(400, fail(check.message));
      }

      let user: Awaited<ReturnType<typeof createUser>>;
      try {
        user = await createUser({
          name: body.name.trim(),
          email,
          username,
          password: body.password,
        });
      } catch (e) {
        // Lost a race the cache couldn't see: the unique index decides.
        if (isUniqueViolation(e))
          return status(409, fail("That username or email is already taken"));
        throw e;
      }
      const token = await startSession(cookie, user.id, {
        ip: clientIp(request, server),
        headers,
      });
      return ok(
        sessionUser(user, token, headers),
        "Welcome! Your account is ready",
      );
    },
    {
      body: t.Object({
        name: t.String({ minLength: 2, maxLength: 80 }),
        username: tUsername,
        email: tEmail,
        password: tPassword,
        /** Required only while REGISTRATION_OTP_REQUIRED is on. */
        otp: t.Optional(tOtp),
      }),
    },
  )
  .post(
    "/login",
    async ({ body, status, cookie, headers, request, server }) => {
      const ip = clientIp(request, server);
      const key = `login:${ip}`;
      if (!rateLimitService.hit(key, LOGIN_LIMIT, LOGIN_WINDOW_MS)) {
        return status(
          429,
          fail("Too many login attempts. Try again in 15 minutes."),
        );
      }
      const user = await findUserByLogin(body.email.trim());
      const valid =
        user && (await Bun.password.verify(body.password, user.passwordHash));
      if (!user || !valid)
        return status(403, fail("Invalid email/username or password"));
      rateLimitService.reset(key);
      if (user.status === "suspended") return status(403, fail(SUSPENDED));

      const token = await startSession(cookie, user.id, {
        ip,
        headers,
      });
      return ok(sessionUser(user, token, headers), "Login successful");
    },
    {
      body: t.Object({
        email: t.String({ minLength: 3 }),
        password: t.String({ minLength: 1 }),
      }),
    },
  )
  .post("/passkey/login/options", ({ status, request, server }) => {
    if (
      !rateLimitService.hit(
        `passkey:${clientIp(request, server)}`,
        PASSKEY_LIMIT,
        LOGIN_WINDOW_MS,
      )
    )
      return status(429, fail("Too many attempts. Try again in 15 minutes."));
    try {
      return ok(passkeyService.beginLogin());
    } catch (err) {
      if (err instanceof PasskeyError) return status(403, fail(err.message));
      throw err;
    }
  })
  .post(
    "/passkey/login/verify",
    async ({ body, status, cookie, headers, request, server }) => {
      let userId: number;
      try {
        userId = await passkeyService.completeLogin(
          body.challengeId,
          body.credential,
        );
      } catch (err) {
        if (err instanceof PasskeyError) return status(403, fail(err.message));
        throw err;
      }
      const [user] = await db
        .select()
        .from(usersTable)
        .where(eq(usersTable.id, userId))
        .limit(1);
      if (!user) return status(403, fail("This passkey isn't recognised"));
      if (user.status === "suspended") return status(403, fail(SUSPENDED));

      // Same session issuance as password login.
      const token = await startSession(cookie, user.id, {
        ip: clientIp(request, server),
        headers,
      });
      return ok(sessionUser(user, token, headers), "Login successful");
    },
    {
      body: t.Object({
        challengeId: t.String({ maxLength: 64 }),
        // Opaque WebAuthn payload: the library does the real validation.
        credential: t.Any(),
      }),
    },
  )
  .post(
    "/password/forgot",
    async ({ body, status, request, server }) => {
      if (
        !rateLimitService.hit(`otp:${clientIp(request, server)}`, 10, 3_600_000)
      )
        return status(429, fail("Too many requests. Try again later."));
      const email = normalizeEmail(body.email);
      // Same response whether or not the account exists (no email enumeration).
      if (await findUserByEmail(email)) {
        const res = await otpService.send(email, "reset_password");
        if (!res.ok && res.reason === "cooldown")
          return status(
            429,
            fail(`Please wait ${res.retryInSec}s before resending`),
          );
      }
      return ok(
        { email },
        "If that email is registered, a reset code has been sent",
      );
    },
    { body: t.Object({ email: tEmail }) },
  )
  .post(
    "/password/reset",
    async ({ body, status }) => {
      const email = normalizeEmail(body.email);
      const user = await findUserByEmail(email);
      if (!user) return status(400, fail("Incorrect code"));
      const check = await otpService.verify(email, "reset_password", body.otp);
      if (!check.ok) return status(400, fail(check.message));
      await db
        .update(usersTable)
        .set({ passwordHash: await Bun.password.hash(body.password) })
        .where(eq(usersTable.id, user.id));
      userCacheService.invalidate(user.id);
      await coreAuthService.revokeAllForUser(user.id);
      return ok(null, "Password updated. Please log in");
    },
    { body: t.Object({ email: tEmail, otp: tOtp, password: tPassword }) },
  )
  .post("/logout", async ({ cookie, headers }) => {
    const bearer = headers.authorization?.startsWith("Bearer ")
      ? headers.authorization.substring(7)
      : undefined;
    const value = cookie?.token?.value;
    const token = typeof value === "string" && value ? value : bearer;
    if (token) await coreAuthService.revokeToken(token);
    cookie?.token?.remove();
    return ok(null, "Logged out successfully");
  })
  .use(authProcessor)
  .get("/me", ({ auth, status }) => {
    if (!auth?.user) return status(401, fail("Not authenticated"));
    return ok(publicUser(auth.user));
  });
