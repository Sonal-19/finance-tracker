import { db } from "$/db";
import { type SelectUser, usersTable, type UserStatus } from "$/db/schema";
import { AppError, isUniqueViolation } from "$/lib/errors";
import { normalizeEmail } from "$/lib/utils";
import type {
  CreateUser,
  EditUser,
  ListUsersQuery,
} from "$/lib/validations/admin-validations";
import { eq } from "drizzle-orm";

import { adminPermissionsOf, targetProblem } from "./admin-access-service";
import {
  EMAIL_TAKEN,
  findUser,
  likeOf,
  logAction,
  mustCan,
  NOTHING,
  notSelf,
  PAGE_SIZE,
  targetOf,
} from "./admin-guard";
import {
  activityCountQuery,
  activityQuery,
  countOf,
  emailOwnerQuery,
  serializeSession,
  userActionsQuery,
  userCountQuery,
  userFilesQuery,
  userListQuery,
  userSessionsQuery,
} from "./admin-queries";
import { authService } from "./auth-service";
import { coreAuthService } from "./core-auth-service";
import { userCacheService } from "./user-cache-service";
import { createUser, deleteUser } from "./user-service";
import {
  normalizeUsername,
  usernameService,
  validateUsername,
} from "./username-service";

class AdminService {
  async users(admin: SelectUser, query: ListUsersQuery) {
    await mustCan(admin, "users.view");
    const page = query.page ?? 1;
    const like = likeOf(query.q);
    const shape = `${like ? "q" : ""}${query.status ? "s" : ""}${query.role ? "r" : ""}`;
    const args = {
      like,
      status: query.status,
      role: query.role,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    };
    const [rows, [total]] = await Promise.all([
      userListQuery(shape).execute(args),
      userCountQuery(shape).execute(args),
    ]);
    return { items: rows, total: total!.n, page, pageSize: PAGE_SIZE };
  }

  async user(me: SelectUser, id: number, token: string | null) {
    await mustCan(me, "users.view");
    const profile = await findUser(id);
    if (!profile) throw new AppError(404, "User not found");
    const mine = await adminPermissionsOf(me);
    const userId = profile.id;
    const [
      transactions,
      splits,
      accounts,
      books,
      people,
      passkeys,
      [files],
      sessions,
      actions,
      grants,
    ] = await Promise.all([
      countOf.transactions.execute({ userId }).then(([r]) => r!.n),
      countOf.splits.execute({ userId }).then(([r]) => r!.n),
      countOf.accounts.execute({ userId }).then(([r]) => r!.n),
      countOf.books.execute({ userId }).then(([r]) => r!.n),
      countOf.people.execute({ userId }).then(([r]) => r!.n),
      countOf.passkeys.execute({ userId }).then(([r]) => r!.n),
      userFilesQuery.execute({ userId }),
      mine.includes("sessions.view")
        ? userSessionsQuery.execute({ userId })
        : [],
      mine.includes("activity.view")
        ? userActionsQuery.execute({ userId })
        : [],
      adminPermissionsOf(profile),
    ]);
    const now = new Date();
    const all = sessions.map((s) => ({
      ...serializeSession(s, token),
      live: s.state === "active" && s.expiresAt > now,
    }));
    return {
      ...profile,
      counts: {
        transactions,
        splits,
        accounts,
        books,
        people,
        passkeys,
        attachments: files!.n,
        storageBytes: Number(files!.bytes),
      },
      sessions: all.filter((s) => s.live),
      pastSessions: all.filter((s) => !s.live).slice(0, 15),
      actions,
      permissions: grants,
      canManage: targetProblem(me, profile) === null,
    };
  }

  async createUser(admin: SelectUser, body: CreateUser) {
    await mustCan(admin, body.role === "admin" ? "master" : "users.create");
    const email = normalizeEmail(body.email);
    const username = normalizeUsername(body.username);
    const invalid = validateUsername(username);
    if (invalid) throw new AppError(400, invalid);
    if (usernameService.isTaken(username))
      throw new AppError(409, "That username is taken");
    const [existing] = await emailOwnerQuery.execute({ email });
    if (existing) throw new AppError(409, EMAIL_TAKEN);
    try {
      const user = await createUser({
        name: body.name.trim(),
        email,
        username,
        password: body.password,
        role: body.role,
      });
      logAction(admin.id, "create_user", user.id, { role: user.role });
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        username: user.username,
        role: user.role,
        createdAt: user.createdAt,
      };
    } catch (e) {
      if (isUniqueViolation(e))
        throw new AppError(409, "That username or email is already taken");
      throw e;
    }
  }

  async editUser(admin: SelectUser, id: number, body: EditUser) {
    const target = await targetOf(admin, "users.edit", id);
    const set: Partial<Pick<SelectUser, "name" | "email" | "username">> = {};
    if (body.name !== undefined) set.name = body.name.trim();
    if (body.email !== undefined) {
      const email = normalizeEmail(body.email);
      if (email !== target.email) {
        const [taken] = await emailOwnerQuery.execute({ email });
        if (taken) throw new AppError(409, EMAIL_TAKEN);
        set.email = email;
      }
    }
    if (body.username !== undefined) {
      const username = normalizeUsername(body.username);
      if (username !== target.username) {
        const invalid = validateUsername(username);
        if (invalid) throw new AppError(400, invalid);
        if (usernameService.isTaken(username))
          throw new AppError(409, "That username is taken");
        set.username = username;
      }
    }
    if (!Object.keys(set).length) return NOTHING;
    try {
      const [row] = await db
        .update(usersTable)
        .set(set)
        .where(eq(usersTable.id, target.id))
        .returning();
      userCacheService.set(row!);
      if (set.username)
        usernameService.set(row!.id, row!.username, target.username);
      logAction(admin.id, "edit_user", row!.id, {
        fields: Object.keys(set).join(", "),
      });
      return `Saved @${row!.username}`;
    } catch (e) {
      if (isUniqueViolation(e))
        throw new AppError(409, "That username or email is already taken");
      throw e;
    }
  }

  async setStatus(admin: SelectUser, id: number, status: UserStatus) {
    notSelf(admin, id, "You can't suspend your own account");
    const before = await targetOf(admin, "users.suspend", id);
    if (before.status === status) return NOTHING;
    const suspend = status === "suspended";
    const [row] = await db
      .update(usersTable)
      .set({ status, suspendedAt: suspend ? new Date() : null })
      .where(eq(usersTable.id, id))
      .returning();
    userCacheService.set(row!);
    if (suspend) await coreAuthService.revokeAllForUser(row!.id);
    logAction(admin.id, suspend ? "suspend" : "reactivate", row!.id);
    return suspend
      ? `@${row!.username} is suspended and signed out everywhere`
      : `@${row!.username} can sign in again`;
  }

  async setPassword(admin: SelectUser, id: number, password: string) {
    notSelf(admin, id, "Change your own password in Settings");
    const target = await targetOf(admin, "users.password", id);
    await authService.setPassword(target.id, password);
    await coreAuthService.revokeAllForUser(target.id);
    logAction(admin.id, "reset_password", target.id);
    return `Password set for @${target.username}; they've been signed out`;
  }

  async deleteUser(admin: SelectUser, id: number, confirm: string) {
    notSelf(admin, id, "Delete your own account from Settings");
    const target = await targetOf(admin, "users.delete", id);
    if (normalizeUsername(confirm) !== target.username)
      throw new AppError(400, `Type ${target.username} to confirm`);
    await deleteUser(target);
    logAction(admin.id, "delete_user", null, {
      username: target.username,
      email: target.email,
    });
    return `Deleted @${target.username} and all their data`;
  }

  async activity(me: SelectUser, page = 1) {
    await mustCan(me, "activity.view");
    const [rows, [total]] = await Promise.all([
      activityQuery.execute({
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
      }),
      activityCountQuery.execute(),
    ]);
    return { items: rows, total: total!.n, page, pageSize: PAGE_SIZE };
  }
}

export const adminService = new AdminService();
