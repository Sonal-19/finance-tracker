import { db } from "$/db";
import {
  adminActionsTable,
  type AdminActionType,
  type AdminPermission,
  type SelectUser,
} from "$/db/schema";
import { AppError } from "$/lib/errors";

import { isMaster, lacks, targetProblem } from "./admin-access-service";
import { findUserQuery } from "./admin-queries";

export const PAGE_SIZE = 25;

export const MASTER_ONLY = "Only the master admin can do that";

export const NOTHING = "Nothing to change";

export const EMAIL_TAKEN = "An account with this email already exists";

export const likeOf = (q?: string) => {
  const s = q?.trim();
  return s ? `%${s.replace(/[\\%_]/g, "\\$&")}%` : null;
};

export const logAction = (
  adminId: number,
  action: AdminActionType,
  targetUserId: number | null,
  details?: Record<string, string | number>,
) =>
  db
    .insert(adminActionsTable)
    .values({ adminId, action, targetUserId, details: details ?? null })
    .execute()
    .catch(console.error);

export function notSelf(admin: SelectUser, id: number, message: string) {
  if (id === admin.id) throw new AppError(400, message);
}

export async function findUser(id: number) {
  const [row] = await findUserQuery.execute({ id });
  return row;
}

export async function mustCan(
  admin: SelectUser,
  need: AdminPermission | "master",
) {
  if (need === "master") {
    if (!isMaster(admin)) throw new AppError(403, MASTER_ONLY);
    return;
  }
  const missing = await lacks(admin, need);
  if (missing) throw new AppError(403, missing);
}

export async function targetOf(
  admin: SelectUser,
  need: AdminPermission | "master",
  targetId: number,
) {
  await mustCan(admin, need);
  const target = await findUser(targetId);
  if (!target) throw new AppError(404, "User not found");
  const problem = targetProblem(admin, target);
  if (problem) throw new AppError(403, problem);
  return target;
}
