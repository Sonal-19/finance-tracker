import { createHash } from "node:crypto";

import { db } from "$/db";
import { p } from "$/db/prepared";

import type { SocialIdentity } from "./social-provider";

const TTL_MS = 10 * 60_000;

export type Proven = SocialIdentity & { refreshToken: string | null };

export class OneTime<T> {
  #entries = new Map<string, { value: T; expiresAt: number }>();

  add(value: T, id = randomKey()) {
    const now = Date.now();
    for (const [k, e] of this.#entries)
      if (e.expiresAt < now) this.#entries.delete(k);
    this.#entries.set(id, { value, expiresAt: now + TTL_MS });
    return id;
  }

  take(id: string) {
    const e = this.#entries.get(id);
    this.#entries.delete(id);
    return e && e.expiresAt >= Date.now() ? e.value : undefined;
  }
}

export const randomKey = () =>
  Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");

export const hashOf = (key: string) =>
  createHash("sha256").update(key).digest();

export const bySubjectQuery = db.query.socialAccountsTable
  .findFirst({
    where: { provider: p("provider"), subject: p("subject") },
    with: { user: true },
  })
  .prepare("social_by_subject");

export const ofUserQuery = db.query.socialAccountsTable
  .findMany({ where: { userId: p("userId") }, orderBy: { id: "asc" } })
  .prepare("social_of_user");

export const userByEmailQuery = db.query.usersTable
  .findFirst({ where: { email: p("email") }, columns: { id: true } })
  .prepare("social_user_by_email");

export const linkValues = (v: Proven, userId: number) => ({
  userId,
  provider: v.provider,
  subject: v.subject,
  email: v.email,
  refreshToken: v.refreshToken,
  clientId: v.clientId,
});

export function appleName(raw: unknown) {
  try {
    const user = (typeof raw === "string" ? JSON.parse(raw) : raw) as {
      name?: { firstName?: string; lastName?: string };
    } | null;
    const name = [user?.name?.firstName, user?.name?.lastName]
      .filter((v) => typeof v === "string")
      .join(" ")
      .trim();
    return name.slice(0, 80) || null;
  } catch {
    return null;
  }
}
