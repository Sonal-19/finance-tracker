import { authService } from "$/lib/services/auth-service";
import { clientIp } from "$/lib/services/rate-limit-service";
import { publicUser, signIn } from "$/lib/services/session-service";
import { socialAuthService } from "$/lib/services/social-auth-service";
import { fail, ok } from "$/lib/utils";
import {
  ForgotPasswordSchema,
  LoginSchema,
  PasskeyLoginSchema,
  RegisterSchema,
  ResetPasswordSchema,
  SendRegisterOtpSchema,
  UsernameQuerySchema,
} from "$/lib/validations/auth-validations";
import {
  SocialCallbackSchema,
  SocialProofSchema,
  StartSocialSchema,
} from "$/lib/validations/social-validations";
import { authProcessor } from "$/pre-processor";
import Elysia from "elysia";

export const authController = new Elysia({
  name: "auth_controller",
  prefix: "/auth",
})
  .derive(({ request, server }) => ({ ip: clientIp(request, server) }))
  .get("/config", () => ok(authService.publicConfig()))
  .get(
    "/username-available",
    ({ query, ip }) => ok(authService.usernameAvailable(query.username, ip)),
    { query: UsernameQuerySchema },
  )
  /** Step 1 of sign-up when REGISTRATION_OTP_REQUIRED is on. */
  .post(
    "/register/send-otp",
    async ({ body, ip }) =>
      ok(
        {
          email: await authService.sendRegisterOtp(
            body.email,
            body.username,
            ip,
          ),
        },
        "Verification code sent to your email",
      ),
    { body: SendRegisterOtpSchema },
  )
  .post(
    "/register",
    async ({ body, ip, cookie, headers }) => {
      const user = await authService.register(body, ip);
      return ok(
        await signIn(cookie, user, { ip, headers }),
        "Welcome! Your account is ready",
      );
    },
    { body: RegisterSchema },
  )
  .post(
    "/login",
    async ({ body, ip, cookie, headers }) => {
      const user = await authService.login(body.email, body.password, ip);
      return ok(
        await signIn(cookie, user, { ip, headers }),
        "Login successful",
      );
    },
    { body: LoginSchema },
  )
  .post("/passkey/login/options", async ({ ip }) =>
    ok(await authService.passkeyOptions(ip)),
  )
  .post(
    "/passkey/login/verify",
    async ({ body, ip, cookie, headers }) => {
      const user = await authService.passkeyLogin(
        body.challengeId,
        body.credential,
      );
      // Same session issuance as password login.
      return ok(
        await signIn(cookie, user, { ip, headers }),
        "Login successful",
      );
    },
    { body: PasskeyLoginSchema },
  )
  /** "Continue with Apple / Google" (social-auth-service.ts). */
  .post("/social/nonce", ({ ip }) => ok(authService.socialNonce(ip)))
  .post(
    "/social/start",
    ({ body, ip }) => ok(authService.socialStart(body, ip)),
    {
      body: StartSocialSchema,
    },
  )
  /** Apple and Google post their answer here from the person's browser. */
  .post(
    "/social/callback",
    async ({ body, redirect }) =>
      redirect(await socialAuthService.callback(body), 303),
    { body: SocialCallbackSchema },
  )
  .post(
    "/social/sign-in",
    async ({ body, ip, cookie, headers }) => {
      const res = await authService.socialSignIn(body, ip);
      if (res.status === "needs_link")
        return ok(res, "You already have an account with this email");
      return ok(
        {
          status: res.status,
          user: await signIn(cookie, res.user, { ip, headers }),
        },
        res.status === "created"
          ? "Welcome! Your account is ready"
          : "Login successful",
      );
    },
    { body: SocialProofSchema },
  )
  .post(
    "/password/forgot",
    async ({ body, ip }) =>
      ok(
        { email: await authService.forgotPassword(body.email, ip) },
        "If that email is registered, a reset code has been sent",
      ),
    { body: ForgotPasswordSchema },
  )
  .post(
    "/password/reset",
    async ({ body }) => {
      await authService.resetPassword(body);
      return ok(null, "Password updated. Please log in");
    },
    { body: ResetPasswordSchema },
  )
  .post("/logout", async ({ cookie, headers }) => {
    const bearer = headers.authorization?.startsWith("Bearer ")
      ? headers.authorization.substring(7)
      : undefined;
    const value = cookie?.token?.value;
    await authService.logout(
      typeof value === "string" && value ? value : bearer,
    );
    cookie?.token?.remove();
    return ok(null, "Logged out successfully");
  })
  .use(authProcessor)
  .get("/me", ({ auth, status }) =>
    auth?.user
      ? ok(publicUser(auth.user))
      : status(401, fail("Not authenticated")),
  );
