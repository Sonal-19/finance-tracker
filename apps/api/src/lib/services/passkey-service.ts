import { db } from "$/db";
import { p } from "$/db/prepared";
import { passkeysTable } from "$/db/schema";
import { ANDROID_ORIGINS, RP_ALLOWED_ORIGINS, RP_ID } from "$/env";
import { AppError } from "$/lib/errors";
import type { RegisterPasskey } from "$/lib/validations/passkey-validations";
import type {
  AuthenticationJSON,
  RegistrationJSON,
} from "@passwordless-id/webauthn";
import { server } from "@passwordless-id/webauthn";
import { and, count, desc, eq } from "drizzle-orm";

import { systemConfigService } from "./system-config-service";

type ChallengeEntry = {
  challenge: string;
  purpose: "register" | "login";
  /** set for "register" only; a login challenge has no user until the
   * credential arrives */
  userId?: number;
  expiresAt: number;
};

const CHALLENGE_TTL_MS = 2 * 60 * 1000;

/** Thrown for failures the user can act on; the message is safe to show.
 * The public methods turn it into an `AppError` (403 on login, 400 when
 * adding one). */
class PasskeyError extends Error {}

async function as<T>(code: 400 | 403, run: () => T | Promise<T>) {
  try {
    return await run();
  } catch (err) {
    if (err instanceof PasskeyError) throw new AppError(code, err.message);
    throw err;
  }
}

const checkOrigin = (origin: string) =>
  ANDROID_ORIGINS.includes(origin) ||
  (RP_ALLOWED_ORIGINS
    ? RP_ALLOWED_ORIGINS.includes(origin)
    : origin.startsWith("http://localhost"));

/**
 * WebAuthn ceremonies. Challenges live a couple of minutes, so they sit in
 * memory (single-process deployment, same as the token cache) and are
 * deleted on first use.
 */
const countQuery = db
  .select({ n: count() })
  .from(passkeysTable)
  .where(eq(passkeysTable.userId, p("userId")))
  .prepare("passkey_count");

const listQuery = db
  .select({
    id: passkeysTable.id,
    title: passkeysTable.title,
    createdAt: passkeysTable.createdAt,
    lastUsedAt: passkeysTable.lastUsedAt,
  })
  .from(passkeysTable)
  .where(eq(passkeysTable.userId, p("userId")))
  .orderBy(desc(passkeysTable.createdAt))
  .prepare("passkey_list");

const credentialIdsQuery = db
  .select({ credentialId: passkeysTable.credentialId })
  .from(passkeysTable)
  .where(eq(passkeysTable.userId, p("userId")))
  .prepare("passkey_credential_ids");

const byCredentialQuery = db
  .select()
  .from(passkeysTable)
  .where(eq(passkeysTable.credentialId, p("id")))
  .limit(1)
  .prepare("passkey_by_credential");

class PasskeyService {
  #challenges = new Map<string, ChallengeEntry>();

  get #config() {
    return systemConfigService.SYSTEM_CONFIG.AUTH;
  }

  #assertEnabled() {
    if (!this.#config.PASSKEY_LOGIN_ENABLED)
      throw new PasskeyError("Passkeys are turned off right now");
  }

  #issueChallenge(purpose: ChallengeEntry["purpose"], userId?: number) {
    const now = Date.now();
    for (const [id, e] of this.#challenges)
      if (e.expiresAt < now) this.#challenges.delete(id);
    const challengeId = crypto.randomUUID();
    const challenge = server.randomChallenge();
    this.#challenges.set(challengeId, {
      challenge,
      purpose,
      userId,
      expiresAt: now + CHALLENGE_TTL_MS,
    });
    return { challengeId, challenge };
  }

  #consumeChallenge(
    challengeId: string,
    purpose: ChallengeEntry["purpose"],
    userId?: number,
  ) {
    const entry = this.#challenges.get(challengeId);
    this.#challenges.delete(challengeId);
    if (
      !entry ||
      entry.purpose !== purpose ||
      entry.expiresAt < Date.now() ||
      entry.userId !== userId
    )
      throw new PasskeyError("This request expired, please try again");
    return entry.challenge;
  }

  async #assertBelowCap(userId: number) {
    const max = this.#config.MAX_PASSKEYS_PER_USER;
    if (max <= 0) return;
    if ((await this.count(userId)) >= max)
      throw new PasskeyError(
        `You can have at most ${max} passkey${max === 1 ? "" : "s"}`,
      );
  }

  /** The user's passkeys and whether / how many they may add. */
  async overview(userId: number) {
    const { PASSKEY_LOGIN_ENABLED, MAX_PASSKEYS_PER_USER } = this.#config;
    return {
      passkeys: await this.#list(userId),
      enabled: PASSKEY_LOGIN_ENABLED,
      /** 0 = unlimited */
      max: MAX_PASSKEYS_PER_USER,
    };
  }

  /** How many the user has. */
  async count(userId: number) {
    const [row] = await countQuery.execute({ userId });
    return row?.n ?? 0;
  }

  #list(userId: number) {
    return listQuery.execute({ userId });
  }

  /** Options for `navigator.credentials.create`. */
  registrationOptions(user: { id: number; email: string; name: string }) {
    return as(400, async () => ({
      ...(await this.#beginRegistration(user.id)),
      user: { id: `ft-${user.id}`, name: user.email, displayName: user.name },
    }));
  }

  register(userId: number, body: RegisterPasskey) {
    return as(400, () =>
      this.#completeRegistration(
        userId,
        body.challengeId,
        body.credential,
        body.title,
      ),
    );
  }

  /** Options for `navigator.credentials.get` (public: no user yet). */
  loginOptions() {
    return as(403, () => this.#beginLogin());
  }

  /** The user id the credential belongs to; the caller issues the session. */
  login(challengeId: string, credential: unknown) {
    return as(403, () => this.#completeLogin(challengeId, credential));
  }

  async #beginRegistration(userId: number) {
    this.#assertEnabled();
    await this.#assertBelowCap(userId);
    const existing = await credentialIdsQuery.execute({ userId });
    return {
      ...this.#issueChallenge("register", userId),
      /** stops one authenticator being enrolled twice for the same user */
      excludeCredentialIds: existing.map((p) => p.credentialId),
    };
  }

  async #completeRegistration(
    userId: number,
    challengeId: string,
    credential: unknown,
    title: string | undefined,
  ) {
    this.#assertEnabled();
    const challenge = this.#consumeChallenge(challengeId, "register", userId);
    let info: Awaited<ReturnType<typeof server.verifyRegistration>>;
    try {
      info = await server.verifyRegistration(credential as RegistrationJSON, {
        challenge,
        origin: checkOrigin,
        userVerified: true,
        domain: RP_ID,
      });
    } catch (err) {
      console.warn("[passkey] registration rejected:", (err as Error)?.message);
      throw new PasskeyError("Could not verify this passkey");
    }
    // Re-check: another registration may have raced in since `begin`.
    await this.#assertBelowCap(userId);
    const [row] = await db
      .insert(passkeysTable)
      .values({
        userId,
        credentialId: info.credential.id,
        publicKey: info.credential.publicKey,
        algorithm: info.credential.algorithm,
        transports: info.credential.transports ?? [],
        counter: info.authenticator.counter ?? 0,
        title: title?.trim() || info.authenticator.name || "Passkey",
      })
      .onConflictDoNothing({ target: passkeysTable.credentialId })
      .returning({ id: passkeysTable.id });
    if (!row) throw new PasskeyError("This passkey is already registered");
    return row;
  }

  #beginLogin() {
    this.#assertEnabled();
    return this.#issueChallenge("login");
  }

  async #completeLogin(challengeId: string, credential: unknown) {
    this.#assertEnabled();
    const challenge = this.#consumeChallenge(challengeId, "login");
    const assertion = credential as AuthenticationJSON;
    const failed = new PasskeyError("This passkey isn't recognised");
    if (typeof assertion?.id !== "string") throw failed;
    const [passkey] = await byCredentialQuery.execute({ id: assertion.id });
    if (!passkey) throw failed;
    try {
      const info = await server.verifyAuthentication(
        assertion,
        {
          id: passkey.credentialId,
          publicKey: passkey.publicKey,
          algorithm: passkey.algorithm as "ES256" | "RS256" | "EdDSA",
          transports: passkey.transports as AuthenticatorTransport[],
        },
        {
          challenge,
          origin: checkOrigin,
          userVerified: true,
          counter: passkey.counter,
          domain: RP_ID,
        },
      );
      await db
        .update(passkeysTable)
        .set({ counter: info.counter, lastUsedAt: new Date() })
        .where(eq(passkeysTable.id, passkey.id));
    } catch (err) {
      console.warn("[passkey] login rejected:", (err as Error)?.message);
      throw failed;
    }
    return passkey.userId;
  }

  async remove(userId: number, passkeyId: number) {
    const rows = await db
      .delete(passkeysTable)
      .where(
        and(eq(passkeysTable.id, passkeyId), eq(passkeysTable.userId, userId)),
      )
      .returning({ id: passkeysTable.id });
    if (!rows.length) throw new AppError(404, "Passkey not found");
  }
}

export const passkeyService = new PasskeyService();
