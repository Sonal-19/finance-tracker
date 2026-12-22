import { db } from "$/db";
import { p } from "$/db/prepared";
import { type SelectUser, userBlocksTable, usersTable } from "$/db/schema";
import { AppError, isUniqueViolation } from "$/lib/errors";
import {
  cleanShortcuts,
  resolveShortcuts,
  shortcutProblems,
} from "$/lib/utils/shortcuts";
import { cleanThemeColors, themeErrors } from "$/lib/utils/theme";
import type {
  DeleteAccount,
  UpdateProfile,
  UpdateUserConfig,
} from "$/lib/validations/profile-validations";
import { and, eq } from "drizzle-orm";

import { authService } from "./auth-service";
import { coreAuthService } from "./core-auth-service";
import { publicUser } from "./session-service";
import { socialAuthService } from "./social-auth-service";
import { systemConfigService } from "./system-config-service";
import { userCacheService } from "./user-cache-service";
import { type UserConfigPatch, userConfigService } from "./user-config-service";
import { deleteUser } from "./user-service";
import {
  normalizeUsername,
  USERNAME_COOLDOWN_DAYS,
  usernameService,
  validateUsername,
} from "./username-service";

const DAY_MS = 86_400_000;
const NO_USER = "No user with that username";

const blocksQuery = db
  .select({ username: usersTable.username, name: usersTable.name })
  .from(userBlocksTable)
  .innerJoin(usersTable, eq(usersTable.id, userBlocksTable.blockedUserId))
  .where(eq(userBlocksTable.userId, p("userId")))
  .orderBy(usersTable.username)
  .prepare("profile_blocks");

/** The user id behind a typed @username (404 when nobody has it). */
function userIdOf(raw: string) {
  const id = usernameService.findUserId(normalizeUsername(raw));
  if (id === null) throw new AppError(404, NO_USER);
  return id;
}

/** The signed-in user's own account: profile, preferences, blocks,
 * password and deletion. */
class ProfileService {
  /** A new username after the checks (cooldown, free, valid), or undefined
   * when it isn't changing. */
  #nextUsername(user: SelectUser, raw?: string) {
    if (raw === undefined) return undefined;
    const next = normalizeUsername(raw);
    if (next === user.username) return undefined;
    const invalid = validateUsername(next);
    if (invalid) throw new AppError(400, invalid);
    const waitMs = user.usernameChangedAt
      ? user.usernameChangedAt.getTime() +
        USERNAME_COOLDOWN_DAYS * DAY_MS -
        Date.now()
      : 0;
    if (waitMs > 0)
      throw new AppError(
        429,
        `You can change your username again in ${Math.ceil(waitMs / DAY_MS)} day(s)`,
      );
    if (usernameService.isTaken(next))
      throw new AppError(409, "That username is taken");
    return next;
  }

  async update(user: SelectUser, body: UpdateProfile) {
    const username = this.#nextUsername(user, body.username);
    const set = {
      ...(username !== undefined && {
        username,
        usernameChangedAt: new Date(),
      }),
      ...(body.taggedExpenses && { taggedExpenses: body.taggedExpenses }),
      ...(body.name !== undefined && { name: body.name.trim() }),
      ...(body.upiId !== undefined && {
        upiId: body.upiId?.trim().toLowerCase() || null,
      }),
      ...(body.monthlyBudget !== undefined && {
        monthlyBudget: body.monthlyBudget,
      }),
    };
    // Only an unchanged username was sent: nothing to write.
    if (!Object.keys(set).length) return publicUser(user);
    let updated: SelectUser | undefined;
    try {
      [updated] = await db
        .update(usersTable)
        .set(set)
        .where(eq(usersTable.id, user.id))
        .returning();
    } catch (e) {
      if (isUniqueViolation(e))
        throw new AppError(409, "That username is taken");
      throw e;
    }
    userCacheService.set(updated!);
    if (username) usernameService.set(user.id, username, user.username);
    return publicUser(updated!);
  }

  /** The user's preferences (shortcuts, theme, dashboard), defaults filled in. */
  config(userId: number) {
    return userConfigService.get(userId);
  }

  async updateConfig(userId: number, body: UpdateUserConfig) {
    const patch: UserConfigPatch = { ...body };
    const system = systemConfigService.SYSTEM_CONFIG;
    if (body.SHORTCUTS) {
      // Checked together with the admin's defaults they sit on top of.
      // Strict here: new keys must fit around today's defaults. (Only a
      // later change to the defaults gives way to them, in resolveShortcuts.)
      const own = cleanShortcuts(body.SHORTCUTS);
      const [problem] = Object.values(
        shortcutProblems({
          ...resolveShortcuts(system.SHORTCUTS.DEFAULTS, null),
          ...own,
        }),
      );
      if (problem) throw new AppError(400, problem);
      patch.SHORTCUTS = own;
    }
    if (body.THEME) {
      const current = (await userConfigService.get(userId)).THEME;
      const colors = cleanThemeColors({ ...current, ...body.THEME });
      const [problem] = themeErrors(system.THEME, colors);
      if (problem) throw new AppError(400, problem);
      patch.THEME = {
        ...body.THEME,
        ...(body.THEME.PRESET !== undefined && { PRESET: colors.PRESET }),
        ...(body.THEME.LIGHT && { LIGHT: colors.LIGHT }),
        ...(body.THEME.DARK && { DARK: colors.DARK }),
        ...(body.THEME.AMOLED && { AMOLED: colors.AMOLED }),
      };
    }
    return userConfigService.update(userId, patch);
  }

  blocks(userId: number) {
    return blocksQuery.execute({ userId });
  }

  /** A blocked user can't tag this user on splits. */
  async block(userId: number, username: string) {
    const id = userIdOf(username);
    if (id === userId) throw new AppError(400, "You can't block yourself");
    await db
      .insert(userBlocksTable)
      .values({ userId, blockedUserId: id })
      .onConflictDoNothing();
  }

  async unblock(userId: number, username: string) {
    const id = userIdOf(username);
    await db
      .delete(userBlocksTable)
      .where(
        and(
          eq(userBlocksTable.userId, userId),
          eq(userBlocksTable.blockedUserId, id),
        ),
      );
  }

  /** Every other session of the user ends; `token` (this one) stays. */
  async changePassword(
    user: SelectUser,
    token: string | null,
    current: string,
    next: string,
  ) {
    if (!user.passwordHash)
      throw new AppError(
        400,
        "You don't have a password yet. Use “Forgot password?” to set one",
      );
    if (!(await Bun.password.verify(current, user.passwordHash)))
      throw new AppError(400, "Current password is incorrect");
    await authService.setPassword(user.id, next);
    await coreAuthService.revokeAllForUser(user.id, token ?? undefined);
  }

  async deleteAccount(user: SelectUser, { password, social }: DeleteAccount) {
    if (social) await socialAuthService.confirm(user.id, social);
    else if (!password || !user.passwordHash)
      throw new AppError(400, "Confirm it's you first");
    else if (!(await Bun.password.verify(password, user.passwordHash)))
      throw new AppError(400, "Password is incorrect");
    if (user.masterSince)
      throw new AppError(
        400,
        "Make another admin the master before deleting your account",
      );
    await deleteUser(user);
  }
}

export const profileService = new ProfileService();
