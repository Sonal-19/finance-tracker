import { db } from "$/db";
import {
  SYSTEM_CONFIG,
  type SystemConfig,
  systemConfigHistoryTable,
  systemConfigTable,
} from "$/db/schema";
import { IS_PROD } from "$/env";
import { AppError } from "$/lib/errors";
import { applyPatch, deepMerge, type DeepPartial } from "$/lib/utils/config";
import {
  cleanShortcuts,
  resolveShortcuts,
  shortcutProblems,
} from "$/lib/utils/shortcuts";
import {
  cleanThemeColors,
  DEFAULT_PRESET,
  themeErrors,
} from "$/lib/utils/theme";
import type { UpdateSystemConfig } from "$/lib/validations/system-config-validations";

import { mailService } from "./mail-service";

export type SystemConfigPatch = DeepPartial<SystemConfig>;

/**
 * Runtime-editable config, loaded once at boot (like CoreAuthService's
 * token cache) and shared by every request from memory. The `system_config`
 * row is the source of truth; `update` writes it and swaps the cached copy.
 */
class SystemConfigService {
  #config: SystemConfig = SYSTEM_CONFIG;
  #initialized: Promise<void> | null = null;

  initialize() {
    if (this.#initialized) return this.#initialized;
    this.#initialized = this.#load();
    return this.#initialized;
  }

  async #load() {
    const [row] = await db.select().from(systemConfigTable).limit(1);
    if (!row) {
      console.info("[SystemConfigService] No saved config, using defaults");
      return;
    }
    this.#config = deepMerge(SYSTEM_CONFIG, row.config);
    console.info("[SystemConfigService] Loaded system config");
  }

  get SYSTEM_CONFIG() {
    return this.#config;
  }

  /** The admin page's save: checks and cleans shortcuts and colours first. */
  save(body: UpdateSystemConfig, modifiedBy: number) {
    // Without a mail key no code can be delivered, so this would lock sign-ups.
    if (
      body.AUTH?.REGISTRATION_OTP_REQUIRED &&
      IS_PROD &&
      !mailService.configured
    )
      throw new AppError(
        400,
        "Set U4SERVICE_API_KEY on the server before requiring an email code",
      );
    for (const [name, scene] of [
      ["Christmas scene", body.CHRISTMAS_SCENE],
      ["New Year scene", body.NEW_YEAR_SCENE],
      ["Diwali scene", body.DIWALI_SCENE],
      ["Holi scene", body.HOLI_SCENE],
      ["Eid scene", body.EID_SCENE],
    ] as const)
      if (
        scene?.START_DATE &&
        scene.END_DATE &&
        scene.START_DATE > scene.END_DATE
      )
        throw new AppError(
          400,
          `${name}: the end date is before the start date`,
        );
    if (body.SHORTCUTS) {
      const defaults = resolveShortcuts(body.SHORTCUTS.DEFAULTS, null);
      const [problem] = Object.values(shortcutProblems(defaults));
      if (problem) throw new AppError(400, `Shortcuts: ${problem}`);
      body.SHORTCUTS.DEFAULTS = cleanShortcuts(defaults);
    }
    if (body.THEME) {
      const colors = cleanThemeColors(body.THEME);
      const [problem] = themeErrors(colors);
      if (problem) throw new AppError(400, `Theme: ${problem}`);
      body.THEME = { ...colors, PRESET: colors.PRESET || DEFAULT_PRESET };
    }
    return this.update(body, modifiedBy);
  }

  async update(patch: SystemConfigPatch, modifiedBy: number) {
    const before = this.#config;
    const after = applyPatch(SYSTEM_CONFIG, before, patch);
    await db.transaction(async (tx) => {
      await tx
        .insert(systemConfigTable)
        .values({ id: 1, config: after })
        .onConflictDoUpdate({
          target: systemConfigTable.id,
          set: { config: after },
        });
      await tx
        .insert(systemConfigHistoryTable)
        .values({ modifiedBy, details: { before, after } });
    });
    this.#config = after;
    return after;
  }
}

export const systemConfigService = new SystemConfigService();
