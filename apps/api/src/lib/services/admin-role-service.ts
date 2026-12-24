import { db } from "$/db";
import {
  adminGrantsTable,
  type SelectUser,
  type UserRole,
  usersTable,
} from "$/db/schema";
import { AppError } from "$/lib/errors";
import type { AdminPermissionList } from "$/lib/validations/admin-validations";
import { eq } from "drizzle-orm";

import { adminPermissionsOf, isMaster } from "./admin-access-service";
import { logAction, NOTHING, notSelf, targetOf } from "./admin-guard";
import { userCacheService } from "./user-cache-service";

class AdminRoleService {
  async access(admin: SelectUser) {
    return {
      master: isMaster(admin),
      permissions: await adminPermissionsOf(admin),
    };
  }

  async setRole(admin: SelectUser, id: number, role: UserRole) {
    notSelf(admin, id, "You can't change your own role");
    const before = await targetOf(admin, "master", id);
    if (before.role === role) return NOTHING;
    const row = await db.transaction(async (tx) => {
      if (role === "user")
        await tx
          .delete(adminGrantsTable)
          .where(eq(adminGrantsTable.userId, id));
      const [r] = await tx
        .update(usersTable)
        .set({ role })
        .where(eq(usersTable.id, id))
        .returning();
      return r!;
    });
    userCacheService.set(row);
    logAction(admin.id, "change_role", row.id, { from: before.role, to: role });
    return role === "admin"
      ? `@${row.username} is now an admin`
      : `@${row.username} is no longer an admin`;
  }

  async setPermissions(
    admin: SelectUser,
    id: number,
    permissions: AdminPermissionList,
  ) {
    const target = await targetOf(admin, "master", id);
    if (target.role !== "admin")
      throw new AppError(400, "Make them an admin first");
    if (isMaster(target))
      throw new AppError(400, "The master admin has every permission");
    const next = [...new Set(permissions)];
    const before = await adminPermissionsOf(target);
    await db.transaction(async (tx) => {
      await tx
        .delete(adminGrantsTable)
        .where(eq(adminGrantsTable.userId, target.id));
      if (next.length)
        await tx.insert(adminGrantsTable).values(
          next.map((permission) => ({
            userId: target.id,
            permission,
            grantedBy: admin.id,
          })),
        );
    });
    const added = next.filter((x) => !before.includes(x));
    const removed = before.filter((x) => !next.includes(x));
    if (added.length || removed.length)
      logAction(admin.id, "change_permissions", target.id, {
        ...(added.length && { added: added.join(", ") }),
        ...(removed.length && { removed: removed.join(", ") }),
      });
    return { permissions: next, username: target.username };
  }

  async transferMaster(admin: SelectUser, id: number) {
    const target = await targetOf(admin, "master", id);
    if (target.id === admin.id)
      throw new AppError(400, "You're already the master admin");
    if (target.role !== "admin" || target.status !== "active")
      throw new AppError(400, "Only an active admin can become master");
    const [mine, theirs] = await db.transaction(async (tx) => {
      const [a] = await tx
        .update(usersTable)
        .set({ masterSince: null })
        .where(eq(usersTable.id, admin.id))
        .returning();
      const [b] = await tx
        .update(usersTable)
        .set({ masterSince: new Date() })
        .where(eq(usersTable.id, target.id))
        .returning();
      await tx
        .delete(adminGrantsTable)
        .where(eq(adminGrantsTable.userId, target.id));
      return [a!, b!];
    });
    userCacheService.set(mine);
    userCacheService.set(theirs);
    logAction(admin.id, "transfer_master", target.id);
    return `@${target.username} is now the master admin`;
  }
}

export const adminRoleService = new AdminRoleService();
