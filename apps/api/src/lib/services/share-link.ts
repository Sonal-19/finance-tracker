import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import type { SelectBookShare } from "$/db/schema";
import { AppError, isUniqueViolation } from "$/lib/errors";
import { today } from "$/lib/utils/period";

import { rateLimitService } from "./rate-limit-service";

export const SHARE_TOKEN_LENGTH = 6;

export const newShareToken = () =>
  randomBytes(6).toString("base64url").slice(0, SHARE_TOKEN_LENGTH);

export const newShareSecret = () => randomBytes(32).toString("hex");

export const isExpired = (s: Pick<SelectBookShare, "expiresOn">) =>
  !!s.expiresOn && s.expiresOn < today();

export async function insertWithToken<R>(
  insert: (token: string) => Promise<R>,
) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await insert(newShareToken());
    } catch (e) {
      if (!isUniqueViolation(e) || attempt >= 4) throw e;
    }
  }
}

const MISS_LIMIT = 30;

const MISS_WINDOW_MS = 15 * 60 * 1000;

export async function lookupFrom<R>(
  ip: string,
  find: () => Promise<R | undefined>,
): Promise<R | null | undefined> {
  const key = `share-miss:${ip}`;
  if (rateLimitService.isOver(key, MISS_LIMIT)) return null;
  const found = await find();
  if (!found) rateLimitService.hit(key, MISS_LIMIT, MISS_WINDOW_MS);
  return found;
}

type Lockable = Pick<SelectBookShare, "secret" | "passwordHash">;

// Tied to the link's secret and current password, so changing the password locks everyone out.
export const shareCookieValue = (s: Lockable) =>
  createHmac("sha256", s.secret)
    .update(s.passwordHash ?? "")
    .digest("hex");

export function isUnlocked(s: Lockable, cookie: unknown) {
  if (!s.passwordHash) return true;
  if (typeof cookie !== "string") return false;
  const want = Buffer.from(shareCookieValue(s));
  const got = Buffer.from(cookie);
  return want.length === got.length && timingSafeEqual(want, got);
}

export type CookieReader = (name: string) => unknown;

export async function checkSharePassword(s: Lockable, password: string) {
  if (s.passwordHash && !(await Bun.password.verify(password, s.passwordHash)))
    throw new AppError(401, "Wrong password");
}

export async function linkValues(body: {
  message?: string | null;
  expiresOn?: string | null;
  password?: string | null;
  upiId?: string | null;
  payeeName?: string | null;
  payButton?: SelectBookShare["payButton"];
}) {
  return {
    ...(body.message !== undefined && {
      message: body.message?.trim() || null,
    }),
    ...(body.expiresOn !== undefined && { expiresOn: body.expiresOn }),
    ...(body.upiId !== undefined && { upiId: body.upiId?.trim() || null }),
    ...(body.payeeName !== undefined && {
      payeeName: body.payeeName?.trim() || null,
    }),
    ...(body.payButton && { payButton: body.payButton }),
    ...(body.password !== undefined && {
      passwordHash: body.password
        ? await Bun.password.hash(body.password)
        : null,
      secret: newShareSecret(),
    }),
  };
}

export const LINK_NOT_FOUND = "This link doesn't exist or has expired";

export const LOCKED = "Enter the password first";

export const CLAIM_LIMIT = 5;

export const CLAIM_WINDOW_MS = 60 * 60 * 1000;

export const UNLOCK_LIMIT = 10;

export const UNLOCK_WINDOW_MS = 10 * 60 * 1000;

export const MAX_PENDING_CLAIMS = 10;

export function unlockAttempt(key: string) {
  if (!rateLimitService.hit(key, UNLOCK_LIMIT, UNLOCK_WINDOW_MS))
    throw new AppError(429, "Too many attempts. Try again in a few minutes.");
}

export function claimAttempt(key: string, pending: number) {
  if (!rateLimitService.hit(key, CLAIM_LIMIT, CLAIM_WINDOW_MS))
    throw new AppError(429, "Too many reports. Try again later.");
  if (pending >= MAX_PENDING_CLAIMS)
    throw new AppError(429, "There are already reports waiting to be checked");
}

export const safeFileName = (name: string) =>
  name.replace(/[^a-zA-Z0-9 _-]/g, "_");
