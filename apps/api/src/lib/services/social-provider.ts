import { createPrivateKey, createSign } from "node:crypto";

import type { SocialProvider } from "$/db/schema";
import { APPLE_SIGN_IN, GOOGLE_CLIENTS, SITE_URL } from "$/env";
import { AppError } from "$/lib/errors";

/*
 * Talking to Apple and Google, plain `fetch` and no SDK: check an ID token,
 * build the sign-in page's address, and (Apple) trade a code for the refresh
 * token that lets us revoke access later. What a verified identity means for
 * SpentOwl accounts is social-auth-service.ts.
 */

export const PROVIDER_NAMES: Record<SocialProvider, string> = {
  apple: "Apple",
  google: "Google",
};

export const SOCIAL_CALLBACK_URL = `${SITE_URL}/api/auth/social/callback`;

const PROVIDERS = {
  apple: {
    issuers: ["https://appleid.apple.com"],
    keysUrl: "https://appleid.apple.com/auth/keys",
    audiences: [APPLE_SIGN_IN.appId, APPLE_SIGN_IN.serviceId],
  },
  google: {
    issuers: ["https://accounts.google.com", "accounts.google.com"],
    keysUrl: "https://www.googleapis.com/oauth2/v3/certs",
    audiences: [GOOGLE_CLIENTS.web, GOOGLE_CLIENTS.ios].filter(Boolean),
  },
} satisfies Record<
  SocialProvider,
  { issuers: string[]; keysUrl: string; audiences: string[] }
>;

/** Who the provider says this is. */
export type SocialIdentity = {
  provider: SocialProvider;
  subject: string;
  /** Only when the provider has verified it. */
  email: string | null;
  name: string | null;
  /** The client the token was made for. */
  clientId: string;
};

type Claims = {
  iss?: string;
  aud?: string;
  exp?: number;
  sub?: string;
  nonce?: string;
  email?: string;
  /** Apple sends "true" as text in some tokens. */
  email_verified?: boolean | string;
  name?: string;
};
type Jwk = JsonWebKey & { kid?: string };

const KEYS_TTL_MS = 60 * 60_000;
/** An unknown key id refetches at most this often. */
const KEYS_RETRY_MS = 60_000;
/** Allowed clock difference with the provider. */
const SKEW_S = 60;

const keyCache = new Map<SocialProvider, { keys: Jwk[]; at: number }>();

async function signingKey(provider: SocialProvider, kid: string) {
  const cached = keyCache.get(provider);
  const age = cached ? Date.now() - cached.at : Number.POSITIVE_INFINITY;
  const known = cached?.keys.find((k) => k.kid === kid);
  if (known && age < KEYS_TTL_MS) return known;
  if (!known && age < KEYS_RETRY_MS) return undefined;
  try {
    const res = await fetch(PROVIDERS[provider].keysUrl, {
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { keys } = (await res.json()) as { keys: Jwk[] };
    keyCache.set(provider, { keys, at: Date.now() });
    return keys.find((k) => k.kid === kid);
  } catch (err) {
    // The keys rarely change: an old one beats turning people away.
    if (known) return known;
    console.error(`[social] ${provider} keys:`, (err as Error).message);
    throw new AppError(
      503,
      `Couldn't reach ${PROVIDER_NAMES[provider]}. Try again in a moment`,
    );
  }
}

const decode = <T>(part: string) =>
  JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as T;

/**
 * Checks an ID token (signature, issuer, audience, expiry, nonce) and
 * returns who it is. `nonce` ties the token to one sign-in we started, so a
 * token copied from elsewhere can't be used.
 */
export async function verifyIdToken(
  provider: SocialProvider,
  idToken: string,
  nonce: string,
): Promise<SocialIdentity> {
  const refuse = (why: string) => {
    console.warn(`[social] ${provider} token refused: ${why}`);
    return new AppError(
      403,
      `Couldn't confirm your ${PROVIDER_NAMES[provider]} account. Try again`,
    );
  };
  const { issuers, audiences } = PROVIDERS[provider];
  const [head = "", body = "", sig = "", ...rest] = idToken.split(".");
  let header: { alg?: string; kid?: string };
  let claims: Claims;
  try {
    header = decode(head);
    claims = decode(body);
  } catch {
    throw refuse("not a JWT");
  }
  if (rest.length || !sig) throw refuse("not a JWT");
  if (header.alg !== "RS256" || !header.kid) throw refuse("algorithm");
  const jwk = await signingKey(provider, header.kid);
  if (!jwk) throw refuse("unknown key");
  const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
  const key = await crypto.subtle.importKey("jwk", jwk, algorithm, false, [
    "verify",
  ]);
  const valid = await crypto.subtle.verify(
    algorithm,
    key,
    Buffer.from(sig, "base64url"),
    Buffer.from(`${head}.${body}`),
  );
  if (!valid) throw refuse("signature");
  if (!claims.iss || !issuers.includes(claims.iss)) throw refuse("issuer");
  if (typeof claims.aud !== "string" || !audiences.includes(claims.aud))
    throw refuse(`audience ${String(claims.aud)}`);
  if (!claims.exp || claims.exp + SKEW_S < Date.now() / 1000)
    throw refuse("expired");
  if (claims.nonce !== nonce) throw refuse("nonce");
  if (!claims.sub) throw refuse("no subject");
  return {
    provider,
    subject: claims.sub,
    email:
      claims.email && String(claims.email_verified) === "true"
        ? claims.email
        : null,
    name: claims.name?.trim() || null,
    clientId: claims.aud,
  };
}

/** The provider's sign-in page, for the website and Apple on Android. The
 * answer comes back as a form POST to `SOCIAL_CALLBACK_URL` with a signed
 * ID token in it, so no client secret is needed. */
export function authorizeUrl(
  provider: SocialProvider,
  { state, nonce }: { state: string; nonce: string },
) {
  const common = {
    redirect_uri: SOCIAL_CALLBACK_URL,
    response_mode: "form_post",
    state,
    nonce,
  };
  // Spaces as %20: Apple doesn't read "+" as one.
  const query = (params: Record<string, string>) =>
    new URLSearchParams({ ...common, ...params })
      .toString()
      .replaceAll("+", "%20");
  return provider === "apple"
    ? `https://appleid.apple.com/auth/authorize?${query({
        client_id: APPLE_SIGN_IN.serviceId,
        response_type: "code id_token",
        scope: "name email",
      })}`
    : `https://accounts.google.com/o/oauth2/v2/auth?${query({
        client_id: GOOGLE_CLIENTS.web,
        response_type: "id_token",
        scope: "openid email profile",
        prompt: "select_account",
      })}`;
}

/** Apple wants a short-lived JWT signed with our key as the client secret;
 * null when the server has no key (then nothing can be revoked). */
function appleClientSecret(clientId: string) {
  const { keyId, teamId, keyP8B64 } = APPLE_SIGN_IN;
  if (!keyId || !teamId || !keyP8B64) return null;
  const b64 = (o: object) =>
    Buffer.from(JSON.stringify(o)).toString("base64url");
  const iat = Math.floor(Date.now() / 1000);
  const unsigned = `${b64({ alg: "ES256", kid: keyId })}.${b64({
    iss: teamId,
    iat,
    exp: iat + 300,
    aud: "https://appleid.apple.com",
    sub: clientId,
  })}`;
  const key = createPrivateKey(
    Buffer.from(keyP8B64, "base64").toString("utf8"),
  );
  const sig = createSign("SHA256")
    .update(unsigned)
    .sign({ key, dsaEncoding: "ieee-p1363" })
    .toString("base64url");
  return `${unsigned}.${sig}`;
}

async function applePost(
  path: "token" | "revoke",
  clientId: string,
  body: Record<string, string>,
) {
  try {
    const secret = appleClientSecret(clientId);
    if (!secret) return null;
    const res = await fetch(`https://appleid.apple.com/auth/${path}`, {
      method: "POST",
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: secret,
        ...body,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return res;
    console.error(`[social] apple ${path}:`, res.status, await res.text());
  } catch (err) {
    console.error(`[social] apple ${path}:`, (err as Error).message);
  }
  return null;
}

/** The refresh token behind an authorization code. Never stops a sign-in:
 * null when Apple refuses or the server has no key. */
export async function appleRefreshToken(clientId: string, code: string) {
  const res = await applePost("token", clientId, {
    grant_type: "authorization_code",
    code,
    // Only codes from the web page were asked for with a redirect.
    ...(clientId === APPLE_SIGN_IN.serviceId && {
      redirect_uri: SOCIAL_CALLBACK_URL,
    }),
  });
  const body = (await res?.json().catch(() => null)) as {
    refresh_token?: string;
  } | null;
  return body?.refresh_token ?? null;
}

/** Tells Apple the link is over, so SpentOwl leaves the person's "Sign in
 * with Apple" list. */
export async function revokeApple(link: {
  refreshToken: string | null;
  clientId: string | null;
}) {
  if (!link.refreshToken || !link.clientId) return;
  await applePost("revoke", link.clientId, {
    token: link.refreshToken,
    token_type_hint: "refresh_token",
  });
}
