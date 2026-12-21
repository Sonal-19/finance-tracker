import { adminPermissions, userRoles, userStatuses } from "$/db/schema";
import { tEnum } from "$/lib/utils/schema";
import { t } from "elysia";

import { tEmail, tPassword, tUsername } from "./auth-validations";

export const AdminIdParams = t.Object({ id: t.Numeric({ minimum: 1 }) });
const tPage = t.Optional(t.Numeric({ minimum: 1 }));
const tSearch = t.Optional(t.String({ maxLength: 100 }));

export const ListUsersQuerySchema = t.Object({
  q: tSearch,
  page: tPage,
  status: t.Optional(tEnum(userStatuses)),
  role: t.Optional(tEnum(userRoles)),
});
export const ListSessionsQuerySchema = t.Object({ q: tSearch, page: tPage });
export const PageQuerySchema = t.Object({ page: tPage });
export const CreateUserSchema = t.Object({
  name: t.String({ minLength: 2, maxLength: 80 }),
  email: tEmail,
  username: tUsername,
  password: tPassword,
  role: t.Optional(tEnum(userRoles)),
});
export const EditUserSchema = t.Object({
  name: t.Optional(t.String({ minLength: 2, maxLength: 80 })),
  email: t.Optional(tEmail),
  username: t.Optional(tUsername),
});
export const RoleSchema = t.Object({ role: tEnum(userRoles) });
export const StatusSchema = t.Object({ status: tEnum(userStatuses) });
export const SetPasswordSchema = t.Object({ password: tPassword });
/** The username, typed to confirm. */
export const DeleteUserSchema = t.Object({
  confirm: t.String({ maxLength: 40 }),
});
export const PermissionsSchema = t.Object({
  permissions: t.Array(tEnum(adminPermissions), { maxItems: 50 }),
});

export type ListUsersQuery = typeof ListUsersQuerySchema.static;
export type ListSessionsQuery = typeof ListSessionsQuerySchema.static;
export type CreateUser = typeof CreateUserSchema.static;
export type EditUser = typeof EditUserSchema.static;
export type AdminPermissionList = typeof PermissionsSchema.static.permissions;
