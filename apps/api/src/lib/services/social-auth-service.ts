import { timingSafeEqual } from "node:crypto";

import { db } from "$/db";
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
  appleName,
  bySubjectQuery,
  hashOf,
  linkValues,
  ofUserQuery,
  OneTime,
  type Proven,
  randomKey,
  userByEmailQuery,
} from "./social-auth-helpers";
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

const RELAY = "@privaterelay.appleid.com";

const expired = () => new AppError(400, "That took too long. Please try again");

class SocialAuthService {
  #nonces = new OneTime<true>();
  #flows = new OneTime<StartSocial & { nonce: string; keyHash: Buffer }>();
  #tickets = new OneTime<{ proven: Proven; keyHash: Buffer }>();

  publicConfig() {
    const { AUTH } = systemConfigService.SYSTEM_CONFIG;
    return {
      apple: {
        app: AUTH.APPLE_LOGIN_ENABLED,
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

  nonce() {
    return { nonce: this.#nonces.add(true) };
  }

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

  async callback(body: SocialCallback) {
    const flow = body.state ? this.#flows.take(body.state) : undefined;
    // In the fragment, so it never reaches a server or its logs.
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

  // Never the last way in: without a password a passkey or the other provider must be left.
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

export const socialAuthService = new SocialAuthService();
