import { db } from "$/db";
import { p } from "$/db/prepared";
import {
  adminGrantsTable,
  type AdminPermission,
  adminPermissions,
  type SelectUser,
} from "$/db/schema";
import { eq } from "drizzle-orm";

type Person = Pick<SelectUser, "id" | "role" | "masterSince">;

export const isMaster = (u: Pick<SelectUser, "masterSince">) =>
  u.masterSince !== null;

const grantsQuery = db
  .select({ permission: adminGrantsTable.permission })
  .from(adminGrantsTable)
  .where(eq(adminGrantsTable.userId, p("userId")))
  .prepare("admin_grants");

export async function adminPermissionsOf(
  user: Person,
): Promise<AdminPermission[]> {
  if (isMaster(user)) return [...adminPermissions];
  if (user.role !== "admin") return [];
  const rows = await grantsQuery.execute({ userId: user.id });
  return rows.map((r) => r.permission);
}

export async function lacks(user: Person, permission: AdminPermission) {
  return (await adminPermissionsOf(user)).includes(permission)
    ? null
    : "You don't have permission to do that";
}

export function targetProblem(actor: Person, target: Person) {
  if (isMaster(target) && actor.id !== target.id)
    return "Only the master admin can change their own account";
  if (target.role === "admin" && !isMaster(actor) && actor.id !== target.id)
    return "Only the master admin can manage other admins";
  return null;
}
