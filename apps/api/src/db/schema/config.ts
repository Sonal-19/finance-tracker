import { FX_FALLBACK_USD_INR } from "$/env";
import { SHARE_DEFAULTS, type SharePrefs } from "$/lib/utils/share";
import { DEFAULT_SHORTCUTS, type ShortcutMap } from "$/lib/utils/shortcuts";
import {
  type DarkStyle,
  DEFAULT_DARK_STYLE,
  DEFAULT_PRESET,
  type GlassStyle,
  type PaletteOverrides,
  type ThemeChoice,
  type ThemeColors,
} from "$/lib/utils/theme-tokens";
import { snakeCase } from "drizzle-orm/pg-core";

import { usersTable } from "./users";

// Admin-editable keys also need UpdateSystemConfigSchema and a field in system-config-sections.tsx.

export const scanAvailabilities = ["off", "admins", "everyone"] as const;

export type ScanAvailability = (typeof scanAvailabilities)[number];

export const SYSTEM_CONFIG = {
  AUTH: {
    REGISTRATION_ENABLED: true,
    REGISTRATION_OTP_REQUIRED: false,
    PASSKEY_LOGIN_ENABLED: true,
    MAX_PASSKEYS_PER_USER: 0,
    APPLE_LOGIN_ENABLED: true,
    GOOGLE_LOGIN_ENABLED: true,
  },
  FX: {
    FALLBACK_USD_INR: FX_FALLBACK_USD_INR,
  },
  SHORTCUTS: {
    DEFAULTS: { ...DEFAULT_SHORTCUTS } as Record<string, string>,
  },
  THEME: {
    PRESET: DEFAULT_PRESET as string,
    LIGHT: {},
    DARK: {},
    AMOLED: {},
  } as ThemeColors,
  SCAN: {
    AVAILABILITY: "everyone" as ScanAvailability,
    DAILY_LIMIT_PER_USER: 30,
  },
  NOTICE: {
    ENABLED: false,
    MESSAGE: "",
  },
  CHRISTMAS_SCENE: {
    ENABLED: false,
    START_DATE: "",
    END_DATE: "",
  },
  NEW_YEAR_SCENE: { ENABLED: false, START_DATE: "", END_DATE: "" },
  DIWALI_SCENE: { ENABLED: false, START_DATE: "", END_DATE: "" },
  HOLI_SCENE: { ENABLED: false, START_DATE: "", END_DATE: "" },
  EID_SCENE: { ENABLED: false, START_DATE: "", END_DATE: "" },
};

export type SystemConfig = typeof SYSTEM_CONFIG;

export const systemConfigTable = snakeCase.table("system_config", (pg) => ({
  id: pg.integer().primaryKey(),
  config: pg.jsonb().$type<SystemConfig>().notNull(),
  updatedAt: pg
    .timestamp({ withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
}));

export const systemConfigHistoryTable = snakeCase.table(
  "system_config_history",
  (pg) => ({
    id: pg.serial().primaryKey(),
    modifiedBy: pg.integer().references(() => usersTable.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    details: pg
      .jsonb()
      .$type<{ before: SystemConfig; after: SystemConfig }>()
      .notNull(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
);

// New keys also need UpdateUserConfigSchema (profile-validations.ts).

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

export const USER_CONFIG = {
  AVATAR: {
    KIND: "initials" as AvatarKind,
    EMOJI: "",
    PHOTO: "",
    BG: "",
  },
  SHORTCUTS: {} as Partial<ShortcutMap>,
  THEME: {
    MODE: "system" as ThemeChoice,
    SYSTEM_DARK: DEFAULT_DARK_STYLE as DarkStyle,
    DEFAULTS_VERSION: 2 as number,
    GLASS: "off" as GlassStyle,
    PRESET: "",
    LIGHT: {} as PaletteOverrides,
    DARK: {} as PaletteOverrides,
    AMOLED: {} as PaletteOverrides,
  },
  DASHBOARD: {
    HERO: "spending" as DashboardHero,
    ACCOUNTS: "bottom" as DashboardAccounts,
    COMING_UP_DAYS: 3 as number,
  },
  CHAT: {
    PRESENCE: "shown" as ChatPrivacy,
    READ_RECEIPTS: "shown" as ChatPrivacy,
  },
  GESTURES: {
    HAPTICS: "on" as OnOff,
    SWIPE: "on" as OnOff,
  },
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
