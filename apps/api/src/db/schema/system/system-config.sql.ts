import { FX_FALLBACK_USD_INR } from "$/env";
import { DEFAULT_SHORTCUTS } from "$/lib/utils/shortcuts";
import { DEFAULT_PRESET, type ThemeColors } from "$/lib/utils/theme";
import { snakeCase } from "drizzle-orm/pg-core";

// NOTE TO FUTURE EDITORS: this is the app's single runtime-editable config
// object. Adding a key means touching every place below, in lockstep - see
// docs/HOW_TO_ADD_SYSTEM_CONFIG_FIELD.md:
//   1. the default here (with a doc comment and the unit)
//   2. read it via `systemConfigService.SYSTEM_CONFIG`, never this export
//   3. `UpdateSystemConfigSchema` in lib/validations/system-config-validations.ts
//   4. a form field in apps/web/src/routes/_app/system-config.tsx
// A key left out of (3) and (4) simply isn't admin-editable and keeps the
// default below.

export const scanAvailabilities = ["off", "admins", "everyone"] as const;
export type ScanAvailability = (typeof scanAvailabilities)[number];

/** Code defaults. The live value is this merged with the `system_config`
 * row (id = 1), so a key added here needs no migration or backfill. */
export const SYSTEM_CONFIG = {
  AUTH: {
    /** when false, new sign-ups are refused (existing users still log in) */
    REGISTRATION_ENABLED: true,
    /** when true, sign-up needs a 6-digit code emailed to the new address
     * (requires U4SERVICE_API_KEY in production). When false the account is created
     * straight away with no email verification. */
    REGISTRATION_OTP_REQUIRED: false,
    /** master switch for "Sign in with passkey" and for adding new
     * passkeys. Existing passkeys stay listed and removable while off. */
    PASSKEY_LOGIN_ENABLED: true,
    /** passkeys one user may register; 0 = unlimited */
    MAX_PASSKEYS_PER_USER: 0,
    /** "Continue with Apple" / "Continue with Google": sign-in, sign-up and
     * linking. While off, linked accounts stay listed and removable. */
    APPLE_LOGIN_ENABLED: true,
    GOOGLE_LOGIN_ENABLED: true,
  },
  FX: {
    /** USD→INR rate (rupees) used only when every exchange-rate source is
     * unreachable. Defaults to the FX_FALLBACK_USD_INR env value. */
    FALLBACK_USD_INR: FX_FALLBACK_USD_INR,
  },
  /** keyboard shortcuts everyone starts with (action id → keys, "" = none;
   * syntax in lib/utils/shortcuts.ts). Users can change their own on top. */
  SHORTCUTS: {
    DEFAULTS: { ...DEFAULT_SHORTCUTS } as Record<string, string>,
  },
  /** colours everyone starts with: a preset from lib/utils/theme.ts plus
   * per-mode token changes (token → "#rrggbb"). Users can change their own
   * on top; saves are refused if any text would be unreadable. */
  THEME: {
    PRESET: DEFAULT_PRESET as string,
    LIGHT: {},
    DARK: {},
    AMOLED: {},
  } as ThemeColors,
  /** Receipt scanning (through U4 Services). Also needs U4SERVICE_API_KEY
   * on the server; without it the scan button never shows. */
  SCAN: {
    /** who gets "Scan receipt": "off", "admins" (to try it out first) or
     * "everyone" */
    AVAILABILITY: "everyone" as ScanAvailability,
    /** scans one user may run per 24 hours; 0 = unlimited */
    DAILY_LIMIT_PER_USER: 30,
  },
  /** banner shown to every logged-in user at the top of the app */
  NOTICE: {
    ENABLED: false,
    MESSAGE: "",
  },
  /** Christmas scene on the dashboard (web and both apps): 3D Christmas
   * trees rise from the bottom corners, gifts pop up between them, and
   * after a few seconds it all sinks away, each time the dashboard opens.
   * GET /api/auth/config sends the one scene to play today as `scene`
   * (`sceneFor` in lib/utils/festivals.ts: when several are on, the one
   * whose window started last wins). */
  CHRISTMAS_SCENE: {
    /** master switch: off = no scene, whatever the dates say */
    ENABLED: false,
    /** inclusive Asia/Kolkata days, "yyyy-MM-dd"; "" = open-ended */
    START_DATE: "",
    END_DATE: "",
  },
  /** The festival shows, same fields as CHRISTMAS_SCENE, about 8 seconds
   * each time the dashboard opens. New Year: night sky, fireworks, confetti
   * from the corners, "Happy New Year <year>". */
  NEW_YEAR_SCENE: { ENABLED: false, START_DATE: "", END_DATE: "" },
  /** Diwali: warm night sky, a row of diyas, flower-pot fountains and
   * fireworks, "Happy Diwali". */
  DIWALI_SCENE: { ENABLED: false, START_DATE: "", END_DATE: "" },
  /** Holi: clouds of coloured powder burst over the screen, "Happy Holi". */
  HOLI_SCENE: { ENABLED: false, START_DATE: "", END_DATE: "" },
  /** Eid: night sky, crescent moon, twinkling stars and golden bursts,
   * "Eid Mubarak". */
  EID_SCENE: { ENABLED: false, START_DATE: "", END_DATE: "" },
};

export type SystemConfig = typeof SYSTEM_CONFIG;

/** Singleton: only the row with id = 1 is ever read or written. */
export const systemConfigTable = snakeCase.table("system_config", (pg) => ({
  id: pg.integer().primaryKey(),
  config: pg.jsonb().$type<SystemConfig>().notNull(),
  updatedAt: pg
    .timestamp({ withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
}));
