import { socialProviders } from "$/db/schema";
import { tEnum } from "$/lib/utils/schema";
import { t } from "elysia";

const tKey = t.String({ minLength: 16, maxLength: 128 });

/** Proof of who someone is at Apple or Google. */
export const SocialProofSchema = t.Union([
  /** From the phone's own sign-in sheet; `nonce` from POST /social/nonce. */
  t.Object({
    provider: tEnum(socialProviders),
    idToken: t.String({ maxLength: 8192 }),
    nonce: tKey,
    /** Apple's authorization code. */
    code: t.Optional(t.String({ maxLength: 2048 })),
    /** Apple gives the name to the app only, and only the first time. */
    name: t.Optional(t.String({ maxLength: 200 })),
  }),
  /** From the sign-in page (POST /social/start), or handed out with
   * `needs_link`. `key` stayed with whoever started. */
  t.Object({ ticket: tKey, key: tKey }),
]);

export const StartSocialSchema = t.Object({
  provider: tEnum(socialProviders),
  /** Where the page returns to: the website or the Android app. */
  client: tEnum(["web", "app"]),
});

/** What Apple and Google POST back; everything is checked in the service. */
export const SocialCallbackSchema = t.Object(
  {
    state: t.Optional(t.String({ maxLength: 128 })),
    id_token: t.Optional(t.String({ maxLength: 8192 })),
    code: t.Optional(t.String({ maxLength: 2048 })),
    error: t.Optional(t.String({ maxLength: 200 })),
    /** Apple, first time only: `{"name":{"firstName","lastName"}}`. Elysia
     * may already have parsed the JSON. */
    user: t.Optional(t.Any()),
  },
  { additionalProperties: true },
);

export const SocialProviderParams = t.Object({
  provider: tEnum(socialProviders),
});

export type SocialProof = typeof SocialProofSchema.static;
export type StartSocial = typeof StartSocialSchema.static;
export type SocialCallback = typeof SocialCallbackSchema.static;
