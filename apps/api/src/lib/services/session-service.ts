import type { SelectUser } from "$/db/schema";
import { IS_PROD, SESSION_DAYS } from "$/env";
import { readAppInfo } from "$/lib/utils/device";
import { amountOf } from "$/lib/utils/money";
import type { Cookie } from "elysia";

import { coreAuthService } from "./core-auth-service";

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

export async function signIn(
  cookie: Record<string, Cookie<unknown>>,
  user: SelectUser,
  meta: { ip?: string | null; headers: Record<string, string | undefined> },
) {
  const token = await startSession(cookie, user.id, meta);
  return sessionUser(user, token, meta.headers);
}

// Only the native app gets the token; browsers can't be given what the httpOnly cookie hides.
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
  const { passwordHash, monthlyBudget, ...rest } = user;
  return {
    ...rest,
    hasPassword: passwordHash !== null,
    monthlyBudget: monthlyBudget === null ? null : amountOf(monthlyBudget),
  };
}
