import { createHash, timingSafeEqual } from "node:crypto";

import { db } from "$/db";
import { p } from "$/db/prepared";
import {
  type SelectSocialAccount,
  type SelectUser,
  socialAccountsTable,
  type SocialProvider,
} from "$/db/schema";
import { GOOGLE_CLIENTS, SITE_URL } from "$/env";
import { AppError, isUniqueViolation } from "$/lib/errors";
import { normalizeEmail } from "$/lib/utils";
import type {
  SocialCallback,
  SocialProof,
  StartSocial,
} from "$/lib/validations/social-validations";
import { and, eq } from "drizzle-orm";

import { passkeyService } from "./passkey-service";
import {
  appleRefreshToken,
  authorizeUrl,
  PROVIDER_NAMES,
  revokeApple,
  type SocialIdentity,
  verifyIdToken,
} from "./social-provider";
import { systemConfigService } from "./system-config-service";
import { createUser } from "./user-service";
import {
  uniqueUsername,
  usernameFromEmail,
  usernameService,
} from "./username-service";

const TTL_MS = 10 * 60_000;
/** Apple's "Hide My Email" addresses: random, so no use for a username. */
const RELAY = "@privaterelay.appleid.com";

/** An identity plus the Apple token that can revoke it. */
type Proven = SocialIdentity & { refreshToken: string | null };

/** Short-lived, single-use entries (single API instance, like the passkey
 * challenges). */
class OneTime<T> {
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

const randomKey = () =>
  Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
const hashOf = (key: string) => createHash("sha256").update(key).digest();

const bySubjectQuery = db.query.socialAccountsTable
  .findFirst({
    where: { provider: p("provider"), subject: p("subject") },
    with: { user: true },
  })
  .prepare("social_by_subject");
const ofUserQuery = db.query.socialAccountsTable
  .findMany({ where: { userId: p("userId") }, orderBy: { id: "asc" } })
  .prepare("social_of_user");
const userByEmailQuery = db.query.usersTable
  .findFirst({ where: { email: p("email") }, columns: { id: true } })
  .prepare("social_user_by_email");

const expired = () => new AppError(400, "That took too long. Please try again");

/**
 * Sign in, sign up and link with Apple or Google.
 *
 * Phones prove who someone is with an ID token from the system's own sheet;
 * the website (and Apple on Android) goes through the provider's page, which
 * ends in a one-time `ticket` only usable with the `key` the starter kept.
 *
 * Signing in matches on the provider's id alone, never on the email: sign-up
 * doesn't always verify emails, so someone could register another person's
 * address and wait for them to "Continue with Google" into it. An email that
 * is already taken answers `needs_link`: sign in the usual way once, then
 * link with the ticket.
 */
class SocialAuthService {
  #nonces = new OneTime<true>();
  #flows = new OneTime<StartSocial & { nonce: string; keyHash: Buffer }>();
  #tickets = new OneTime<{ proven: Proven; keyHash: Buffer }>();

  /** Which buttons each client may show. */
  publicConfig() {
    const { AUTH } = systemConfigService.SYSTEM_CONFIG;
    return {
      apple: {
        app: AUTH.APPLE_LOGIN_ENABLED,
        // Apple only returns to https addresses, so not in development.
        web: AUTH.APPLE_LOGIN_ENABLED && SITE_URL.startsWith("https://"),
      },
      google: {
        enabled: AUTH.GOOGLE_LOGIN_ENABLED && !!GOOGLE_CLIENTS.web,
        webClientId: GOOGLE_CLIENTS.web,
        iosClientId: GOOGLE_CLIENTS.ios,
      },
    };
  }

  #assertEnabled(provider: SocialProvider) {
    const { AUTH } = systemConfigService.SYSTEM_CONFIG;
    const on =
      provider === "apple"
        ? AUTH.APPLE_LOGIN_ENABLED
        : AUTH.GOOGLE_LOGIN_ENABLED && !!GOOGLE_CLIENTS.web;
    if (!on)
      throw new AppError(
        403,
        `Continuing with ${PROVIDER_NAMES[provider]} is turned off right now`,
      );
  }

  /** For a phone's sign-in sheet; comes back inside the ID token. */
  nonce() {
    return { nonce: this.#nonces.add(true) };
  }

  /** The provider page to open. `key` stays with the caller. */
  start({ provider, client }: StartSocial) {
    this.#assertEnabled(provider);
    const key = randomKey();
    const nonce = randomKey();
    const state = this.#flows.add({
      provider,
      client,
      nonce,
      keyHash: hashOf(key),
    });
    return { url: authorizeUrl(provider, { state, nonce }), key };
  }

  /** The provider's answer → where to send the browser: back to the website
   * or the app, with a ticket or an error. */
  async callback(body: SocialCallback) {
    const flow = body.state ? this.#flows.take(body.state) : undefined;
    // In the fragment on the web: it never reaches a server or its logs.
    const back = (params: Record<string, string>) => {
      const q = new URLSearchParams(params).toString();
      return flow?.client === "app"
        ? `financetracker://social-auth?${q}`
        : `${SITE_URL}/social#${q}`;
    };
    if (!flow) return back({ error: "expired" });
    if (body.error || !body.id_token)
      return back({
        error: /cancel|denied/.test(body.error ?? "") ? "cancelled" : "failed",
      });
    try {
      const identity = await verifyIdToken(
        flow.provider,
        body.id_token,
        flow.nonce,
      );
      const proven = await this.#prove(
        { ...identity, name: identity.name ?? appleName(body.user) },
        body.code,
      );
      return back({
        ticket: this.#tickets.add({ proven, keyHash: flow.keyHash }),
      });
    } catch (err) {
      if (!(err instanceof AppError)) console.error("[social] callback", err);
      return back({ error: "failed" });
    }
  }

  /** Apple's code only lives minutes, so it's traded right away, and only
   * when we don't hold a token for this person yet. */
  async #prove(identity: SocialIdentity, code?: string): Promise<Proven> {
    if (identity.provider !== "apple" || !code)
      return { ...identity, refreshToken: null };
    const link = await bySubjectQuery.execute(identity);
    return {
      ...identity,
      refreshToken: link?.refreshToken
        ? null
        : await appleRefreshToken(identity.clientId, code),
    };
  }

  /** Who the proof belongs to. Uses it up. */
  async identify(proof: SocialProof): Promise<Proven> {
    if ("ticket" in proof) {
      const entry = this.#tickets.take(proof.ticket);
      if (!entry || !timingSafeEqual(entry.keyHash, hashOf(proof.key)))
        throw expired();
      this.#assertEnabled(entry.proven.provider);
      return entry.proven;
    }
    this.#assertEnabled(proof.provider);
    if (!this.#nonces.take(proof.nonce)) throw expired();
    const identity = await verifyIdToken(
      proof.provider,
      proof.idToken,
      proof.nonce,
    );
    return this.#prove(
      { ...identity, name: identity.name ?? (proof.name?.trim() || null) },
      proof.code,
    );
  }

  /** Signs in the linked user, else signs up a new one, else (the email has
   * an account already) says to link first. */
  async signIn(proof: SocialProof) {
    const proven = await this.identify(proof);
    const link = await bySubjectQuery.execute(proven);
    if (link) {
      await this.#used(link, proven);
      return { status: "signed_in" as const, user: link.user as SelectUser };
    }
    const provider = PROVIDER_NAMES[proven.provider];
    if (!proven.email)
      throw new AppError(
        400,
        `${provider} didn't share an email address. Create an account with your email, then link ${provider} in Settings`,
      );
    const email = normalizeEmail(proven.email);
    if (await userByEmailQuery.execute({ email })) {
      const key = randomKey();
      return {
        status: "needs_link" as const,
        provider: proven.provider,
        email,
        ticket: this.#tickets.add({ proven, keyHash: hashOf(key) }),
        key,
      };
    }
    if (!systemConfigService.SYSTEM_CONFIG.AUTH.REGISTRATION_ENABLED)
      throw new AppError(403, "New sign-ups are closed right now");
    return {
      status: "created" as const,
      user: await this.#signUp(proven, email),
    };
  }

  /** No form: the name comes from the provider, the username is made up
   * (both can be changed in Settings), there is no password. */
  async #signUp(proven: Proven, email: string) {
    const name = proven.name?.slice(0, 80) ?? "";
    const base = usernameFromEmail(
      !email.endsWith(RELAY)
        ? email
        : /[a-z0-9]/i.test(name)
          ? name
          : "owl_user",
    );
    const username = uniqueUsername(base, {
      has: (u) => usernameService.isTaken(u),
    });
    let id: number | null = null;
    try {
      return await db.transaction(async (tx) => {
        const user = await createUser(
          {
            name: name.length >= 2 ? name : username,
            email,
            username,
            password: null,
          },
          tx,
        );
        id = user.id;
        await tx
          .insert(socialAccountsTable)
          .values({ ...linkValues(proven, user.id), lastUsedAt: new Date() });
        return user;
      });
    } catch (e) {
      // `createUser` had already noted the username of the undone user.
      if (id !== null && usernameService.findUserId(username) === id)
        usernameService.remove(username);
      // A double tap or a lost race: the unique indexes decide.
      if (isUniqueViolation(e))
        throw new AppError(409, "That didn't go through. Please try again");
      throw e;
    }
  }

  async #used(link: SelectSocialAccount, proven: Proven) {
    await db
      .update(socialAccountsTable)
      .set({
        lastUsedAt: new Date(),
        ...(proven.email && { email: proven.email }),
        ...(proven.refreshToken && {
          refreshToken: proven.refreshToken,
          clientId: proven.clientId,
        }),
      })
      .where(eq(socialAccountsTable.id, link.id));
  }

  /** The user's linked accounts, one entry per provider. */
  async overview(userId: number) {
    const links = await ofUserQuery.execute({ userId });
    return links.map(({ provider, email, createdAt, lastUsedAt }) => ({
      provider,
      email,
      createdAt,
      lastUsedAt,
    }));
  }

  async link(userId: number, proof: SocialProof) {
    const proven = await this.identify(proof);
    const provider = PROVIDER_NAMES[proven.provider];
    const existing = await bySubjectQuery.execute(proven);
    if (existing) {
      if (existing.userId !== userId)
        throw new AppError(
          409,
          `That ${provider} account is already linked to another SpentOwl account`,
        );
      await this.#used(existing, proven);
      return provider;
    }
    try {
      await db.insert(socialAccountsTable).values(linkValues(proven, userId));
    } catch (e) {
      if (isUniqueViolation(e))
        throw new AppError(
          409,
          `You already have a ${provider} account linked. Unlink it first`,
        );
      throw e;
    }
    return provider;
  }

  /** Never the last way in: without a password there must be a passkey or
   * the other provider left. */
  async unlink(user: SelectUser, provider: SocialProvider) {
    const links = await ofUserQuery.execute({ userId: user.id });
    const link = links.find((l) => l.provider === provider);
    const name = PROVIDER_NAMES[provider];
    if (!link) throw new AppError(404, `${name} isn't linked`);
    if (
      !user.passwordHash &&
      links.length === 1 &&
      !(await passkeyService.count(user.id))
    )
      throw new AppError(
        400,
        `${name} is your only way to sign in. Set a password first (“Forgot password?” on the sign-in screen)`,
      );
    await db
      .delete(socialAccountsTable)
      .where(
        and(
          eq(socialAccountsTable.id, link.id),
          eq(socialAccountsTable.userId, user.id),
        ),
      );
    void revokeApple(link);
    return name;
  }

  /** Confirms the signed-in user again (before deleting the account). */
  async confirm(userId: number, proof: SocialProof) {
    const proven = await this.identify(proof);
    const link = await bySubjectQuery.execute(proven);
    if (link?.userId !== userId)
      throw new AppError(
        403,
        `That ${PROVIDER_NAMES[proven.provider]} account isn't linked to this SpentOwl account`,
      );
    await this.#used(link, proven);
  }
}

const linkValues = (v: Proven, userId: number) => ({
  userId,
  provider: v.provider,
  subject: v.subject,
  email: v.email,
  refreshToken: v.refreshToken,
  clientId: v.clientId,
});

/** Apple's `user` form field (first sign-in only) → "First Last". */
function appleName(raw: unknown) {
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

export const socialAuthService = new SocialAuthService();
