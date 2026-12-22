import {
  AVATAR_KINDS,
  CHAT_PRIVACY,
  DASHBOARD_ACCOUNTS,
  DASHBOARD_HEROES,
  ON_OFF,
  taggedExpenseModes,
} from "$/db/schema";
import { USERNAME_PATTERN } from "$/lib/services/username-service";
import { tEnum } from "$/lib/utils/schema";
import {
  SHARE_FORMATS,
  SHARE_QR_STYLES,
  SHARE_TEMPLATES,
  SHARE_VISIBILITY,
} from "$/lib/utils/share";
import { DARK_STYLES, GLASS_STYLES, THEME_CHOICES } from "$/lib/utils/theme";
import { t } from "elysia";

import { SocialProofSchema } from "./social-validations";

export const UpdateProfileSchema = t.Object({
  username: t.Optional(t.String({ pattern: USERNAME_PATTERN })),
  taggedExpenses: t.Optional(tEnum(taggedExpenseModes)),
  name: t.Optional(t.String({ minLength: 2, maxLength: 80 })),
  /** e.g. name@okbank; null or "" clears it. Shown to people the user
   * splits with so they can pay them from a UPI app. */
  upiId: t.Optional(
    t.Nullable(
      t.String({
        maxLength: 100,
        pattern: "^$|^[a-zA-Z0-9.\\-_]{2,256}@[a-zA-Z][a-zA-Z0-9.]{1,63}$",
      }),
    ),
  ),
  monthlyBudget: t.Optional(t.Nullable(t.Integer({ minimum: 0 }))),
});

const tPalette = t.Record(t.String(), t.String({ maxLength: 9 }));

// NOTE TO FUTURE EDITORS: the write contract for USER_CONFIG
// (db/schema/users/user-config.sql.ts). A key missing here is stripped from
// patches. Each group is optional; inside one, every key is optional too and
// replaces the saved value as a whole.
export const UpdateUserConfigSchema = t.Object({
  /** Initials or an emoji; "photo" goes back to the uploaded one (PHOTO is
   * only set by `POST /profile/avatar`). */
  AVATAR: t.Optional(
    t.Partial(
      t.Object({
        KIND: tEnum(AVATAR_KINDS),
        EMOJI: t.String({ maxLength: 16 }),
        BG: t.String({ pattern: "^(#[0-9a-fA-F]{6})?$" }),
      }),
    ),
  ),
  /** action id → keys; only the differences from the admin's defaults */
  SHORTCUTS: t.Optional(t.Record(t.String(), t.String({ maxLength: 40 }))),
  THEME: t.Optional(
    t.Partial(
      t.Object({
        MODE: tEnum(THEME_CHOICES),
        SYSTEM_DARK: tEnum(DARK_STYLES),
        GLASS: tEnum(GLASS_STYLES),
        PRESET: t.String({ maxLength: 20 }),
        LIGHT: tPalette,
        DARK: tPalette,
        AMOLED: tPalette,
      }),
    ),
  ),
  DASHBOARD: t.Optional(
    t.Partial(
      t.Object({
        HERO: tEnum(DASHBOARD_HEROES),
        ACCOUNTS: tEnum(DASHBOARD_ACCOUNTS),
        COMING_UP_DAYS: t.Integer({ minimum: 0, maximum: 30 }),
      }),
    ),
  ),
  CHAT: t.Optional(
    t.Partial(
      t.Object({
        PRESENCE: tEnum(CHAT_PRIVACY),
        READ_RECEIPTS: tEnum(CHAT_PRIVACY),
      }),
    ),
  ),
  GESTURES: t.Optional(
    t.Partial(
      t.Object({
        HAPTICS: tEnum(ON_OFF),
        SWIPE: tEnum(ON_OFF),
      }),
    ),
  ),
  SHARE: t.Optional(
    t.Partial(
      t.Object({
        FORMAT: tEnum(SHARE_FORMATS),
        TEMPLATE: tEnum(SHARE_TEMPLATES),
        QR: tEnum(SHARE_QR_STYLES),
        AMOUNT: tEnum(SHARE_VISIBILITY),
        NOTE: tEnum(SHARE_VISIBILITY),
        CATEGORY: tEnum(SHARE_VISIBILITY),
        DATE: tEnum(SHARE_VISIBILITY),
        UPI: tEnum(SHARE_VISIBILITY),
      }),
    ),
  ),
});

export const AvatarSchema = t.Object({ file: t.File() });

export const BlockSchema = t.Object({ username: t.String({ maxLength: 40 }) });
export const ChangePasswordSchema = t.Object({
  currentPassword: t.String({ minLength: 1 }),
  newPassword: t.String({ minLength: 8, maxLength: 128 }),
});
/** The password, or Apple / Google again for someone who has none. */
export const DeleteAccountSchema = t.Object({
  password: t.Optional(t.String({ minLength: 1 })),
  social: t.Optional(SocialProofSchema),
});

export type DeleteAccount = typeof DeleteAccountSchema.static;
export type UpdateProfile = typeof UpdateProfileSchema.static;
export type UpdateUserConfig = typeof UpdateUserConfigSchema.static;
