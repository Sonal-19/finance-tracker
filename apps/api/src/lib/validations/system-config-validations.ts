import { scanAvailabilities } from "$/db/schema";
import { tEnum } from "$/lib/utils/schema";
import { t } from "elysia";

/** A dashboard scene's switch and its optional days. */
const sceneSchema = t.Object({
  ENABLED: t.Boolean(),
  /** "yyyy-MM-dd" or "" (open-ended) */
  START_DATE: t.String({ pattern: "^(\\d{4}-\\d{2}-\\d{2})?$" }),
  END_DATE: t.String({ pattern: "^(\\d{4}-\\d{2}-\\d{2})?$" }),
});

// NOTE TO FUTURE EDITORS: this schema is the admin page's write contract for
// SYSTEM_CONFIG (db/schema/system/system-config.sql.ts). A key missing here
// is stripped from incoming patches, so admins can't change it. Keep it in
// lockstep with the defaults and the form in
// apps/web/src/routes/_app/system-config.tsx - see
// docs/HOW_TO_ADD_SYSTEM_CONFIG_FIELD.md.
export const UpdateSystemConfigSchema = t.Object({
  AUTH: t.Optional(
    t.Object({
      REGISTRATION_ENABLED: t.Boolean(),
      REGISTRATION_OTP_REQUIRED: t.Boolean(),
      PASSKEY_LOGIN_ENABLED: t.Boolean(),
      /** 0 = unlimited */
      MAX_PASSKEYS_PER_USER: t.Integer({ minimum: 0, maximum: 1000 }),
      APPLE_LOGIN_ENABLED: t.Boolean(),
      GOOGLE_LOGIN_ENABLED: t.Boolean(),
    }),
  ),
  FX: t.Optional(
    t.Object({
      FALLBACK_USD_INR: t.Number({ minimum: 1, maximum: 10_000 }),
    }),
  ),
  SCAN: t.Optional(
    t.Object({
      AVAILABILITY: tEnum(scanAvailabilities),
      /** 0 = unlimited */
      DAILY_LIMIT_PER_USER: t.Integer({ minimum: 0, maximum: 10_000 }),
    }),
  ),
  NOTICE: t.Optional(
    t.Object({
      ENABLED: t.Boolean(),
      MESSAGE: t.String({ maxLength: 500 }),
    }),
  ),
  CHRISTMAS_SCENE: t.Optional(sceneSchema),
  NEW_YEAR_SCENE: t.Optional(sceneSchema),
  DIWALI_SCENE: t.Optional(sceneSchema),
  HOLI_SCENE: t.Optional(sceneSchema),
  EID_SCENE: t.Optional(sceneSchema),
  SHORTCUTS: t.Optional(
    t.Object({
      /** action id → keys; checked with shortcutProblems before saving */
      DEFAULTS: t.Record(t.String(), t.String({ maxLength: 40 })),
    }),
  ),
  THEME: t.Optional(
    t.Object({
      /** a preset id from lib/utils/theme.ts */
      PRESET: t.String({ maxLength: 20 }),
      /** token → "#rrggbb"; checked with themeErrors before saving */
      LIGHT: t.Record(t.String(), t.String({ maxLength: 9 })),
      DARK: t.Record(t.String(), t.String({ maxLength: 9 })),
      AMOLED: t.Record(t.String(), t.String({ maxLength: 9 })),
    }),
  ),
});

export type UpdateSystemConfig = typeof UpdateSystemConfigSchema.static;
