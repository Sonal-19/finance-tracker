import { SHARE_DEFAULTS, type SharePrefs } from "$/lib/utils/share";
import type { ShortcutMap } from "$/lib/utils/shortcuts";
import type {
  DarkStyle,
  GlassStyle,
  PaletteOverrides,
  ThemeChoice,
} from "$/lib/utils/theme";
import { snakeCase } from "drizzle-orm/pg-core";

import { usersTable } from "./users.sql";

// NOTE TO FUTURE EDITORS: a user's own preferences, one JSONB row per user,
// the per-user twin of SYSTEM_CONFIG. Adding a key:
//   1. the default here (with a doc comment)
//   2. read it via `userConfigService.get(userId)`, never the raw row
//   3. `UpdateUserConfigSchema` in lib/validations/profile-validations.ts
//   4. a control on the web Settings page (`useUserConfig()` reads it)
// No migration: rows that predate the key get the default via `deepMerge`.

export const DASHBOARD_HEROES = ["spending", "balance"] as const;
export type DashboardHero = (typeof DASHBOARD_HEROES)[number];
export const DASHBOARD_ACCOUNTS = ["bottom", "top", "hidden"] as const;
export type DashboardAccounts = (typeof DASHBOARD_ACCOUNTS)[number];
export const CHAT_PRIVACY = ["shown", "hidden"] as const;
export type ChatPrivacy = (typeof CHAT_PRIVACY)[number];
export const ON_OFF = ["on", "off"] as const;
export const AVATAR_KINDS = ["initials", "emoji", "photo"] as const;
export type AvatarKind = (typeof AVATAR_KINDS)[number];
export type OnOff = (typeof ON_OFF)[number];

/** Code defaults. The live value is this merged with the user's row. */
export const USER_CONFIG = {
  /** The picture beside their name (the phone's Home, Settings): their
   * initials, an emoji, or a photo they uploaded (`POST /api/profile/avatar`;
   * PHOTO is its file's id, set only by the API, "" = none). A "photo" with
   * no PHOTO shows the initials. BG is the emoji's disc ("#rrggbb"; "" =
   * the viewer's accent). Shown to people they split and chat with. */
  AVATAR: {
    KIND: "initials" as AvatarKind,
    EMOJI: "",
    PHOTO: "",
    BG: "",
  },
  /** The user's own keyboard shortcut changes over the admin's defaults
   * (action id → keys, "" = off); only differences are stored. */
  SHORTCUTS: {} as Partial<ShortcutMap>,
  THEME: {
    /** What their devices show; "system" follows the OS. */
    MODE: "system" as ThemeChoice,
    /** The dark mode "system" switches to. */
    SYSTEM_DARK: "dark" as DarkStyle,
    /** Glass on the floating parts (header, tab bar, sheets, menus):
     * "frosted" blurs what's behind, "liquid" also bends it (Chromium;
     * elsewhere frosted). Turns itself off for reduced transparency. */
    GLASS: "off" as GlassStyle,
    /** "" = the admin's preset. */
    PRESET: "",
    /** Their colour changes per mode (token → "#rrggbb"). */
    LIGHT: {} as PaletteOverrides,
    DARK: {} as PaletteOverrides,
    AMOLED: {} as PaletteOverrides,
  },
  DASHBOARD: {
    /** The card on top: this month's spending, or the total balance. */
    HERO: "spending" as DashboardHero,
    /** Where the payment-method balances strip sits. */
    ACCOUNTS: "bottom" as DashboardAccounts,
    /** Home's "Coming up" card shows a reminder or a recurring entry from
     * this many days before it (0 = no card). */
    COMING_UP_DAYS: 3 as number,
  },
  CHAT: {
    /** Online dot and "last seen" shown to people they chat with. Like
     * WhatsApp it works both ways: hide yours and you can't see theirs. */
    PRESENCE: "shown" as ChatPrivacy,
    /** Read receipts ("Seen" ticks). Both ways too: turned off, others
     * don't see when you read, and you don't see when they read. */
    READ_RECEIPTS: "shown" as ChatPrivacy,
  },
  GESTURES: {
    /** Small vibrations on long press, swipe, save and errors (Android
     * vibrates; iPhone gets the system tick where Safari allows it). */
    HAPTICS: "on" as OnOff,
    /** Swiping a row sideways shows its actions (Edit, Delete…). */
    SWIPE: "on" as OnOff,
  },
  /** What Share on a transaction or a balance sends, so it's one tap:
   * FORMAT photo / text / both, TEMPLATE the picture's look ("theme" =
   * the app's current mode), QR the QR codes' style, and AMOUNT / NOTE / CATEGORY / DATE shown or
   * hidden (on the picture and in the text). The share screen can still
   * change any of them for one share. */
  SHARE: { ...SHARE_DEFAULTS } as SharePrefs,
};

export type UserConfig = typeof USER_CONFIG;

export const userConfigTable = snakeCase.table("user_config", (pg) => ({
  userId: pg
    .integer()
    .primaryKey()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  config: pg.jsonb().$type<UserConfig>().notNull(),
  updatedAt: pg
    .timestamp({ withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
}));
