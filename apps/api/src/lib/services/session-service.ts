import type { Cookie } from "elysia";
import type { SelectUser } from "$/db/schema";
import { IS_PROD, SESSION_DAYS } from "$/env";
import { readAppInfo } from "$/lib/utils/device";
import { amountOf } from "$/lib/utils/money";
import { coreAuthService } from "./core-auth-service";

/** Issues a session token and stores it in the httpOnly `token` cookie. */
export async function startSession(
  cookie: Record<string, Cookie<unknown>>,
  userId: number,
  meta: { ip?: string | null; headers: Record<string, string | undefined> },
) {
  const { token, expiresAt } = await coreAuthService.issueToken(userId, {
    ip: meta.ip,
    userAgent: meta.headers["user-agent"],
    app: readAppInfo(meta.headers),
  });
  cookie.token?.set({
    value: token,
    path: "/",
    secure: IS_PROD,
    httpOnly: true,
    sameSite: "lax",
    expires: expiresAt,
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
  return token;
}

/** The login/register answer: the public user, plus the session token for
 * the native app only (it keeps it in the Keychain, as it can't read the
 * httpOnly cookie). Browsers never get the token. */
export function sessionUser(
  user: SelectUser,
  token: string,
  headers: Record<string, string | undefined>,
) {
  const native = readAppInfo(headers) !== null;
  return { ...publicUser(user), ...(native ? { token } : {}) } as ReturnType<
    typeof publicUser
  > & { token?: string };
}

export function publicUser(user: SelectUser) {
  const { passwordHash: _passwordHash, monthlyBudget, ...rest } = user;
  return {
    ...rest,
    monthlyBudget: monthlyBudget === null ? null : amountOf(monthlyBudget),
  };
}
