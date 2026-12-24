import { socialProviders } from "$/db/schema";
import { tEnum } from "$/lib/utils/schema";
import { t } from "elysia";

const tKey = t.String({ minLength: 16, maxLength: 128 });

export const SocialProofSchema = t.Union([
  t.Object({
    provider: tEnum(socialProviders),
    idToken: t.String({ maxLength: 8192 }),
    nonce: tKey,
    code: t.Optional(t.String({ maxLength: 2048 })),
    name: t.Optional(t.String({ maxLength: 200 })),
  }),
  t.Object({ ticket: tKey, key: tKey }),
]);

export const StartSocialSchema = t.Object({
  provider: tEnum(socialProviders),
  client: tEnum(["web", "app"]),
});

export const SocialCallbackSchema = t.Object(
  {
    state: t.Optional(t.String({ maxLength: 128 })),
    id_token: t.Optional(t.String({ maxLength: 8192 })),
    code: t.Optional(t.String({ maxLength: 2048 })),
    error: t.Optional(t.String({ maxLength: 200 })),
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
