import { t } from "elysia";
import { apnsEnvironments, pushProviders } from "$/db/schema";
import { tEnum } from "$/lib/utils/schema";

export const BrowserSubscriptionSchema = t.Object({
  endpoint: t.String({ format: "uri", maxLength: 2048 }),
  keys: t.Object({
    p256dh: t.String({ minLength: 20, maxLength: 200 }),
    auth: t.String({ minLength: 8, maxLength: 100 }),
  }),
});
export const RemoveBrowserSchema = t.Object({
  endpoint: t.String({ maxLength: 2048 }),
});
export const NativeTokenSchema = t.Object({
  provider: tEnum(pushProviders),
  token: t.String({ minLength: 32, maxLength: 4096 }),
  /** APNs only: which Apple server issued the token. */
  environment: t.Optional(tEnum(apnsEnvironments)),
});
export const RemoveNativeSchema = t.Object({
  token: t.String({ maxLength: 4096 }),
});

export type BrowserSubscription = typeof BrowserSubscriptionSchema.static;
export type NativeToken = typeof NativeTokenSchema.static;
