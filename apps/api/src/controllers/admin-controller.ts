import { adminOverview } from "$/lib/services/admin-overview";
import { adminRoleService } from "$/lib/services/admin-role-service";
import { adminService } from "$/lib/services/admin-service";
import { adminSessionService } from "$/lib/services/admin-session-service";
import { ok } from "$/lib/utils";
import {
  AdminIdParams,
  CreateUserSchema,
  DeleteUserSchema,
  EditUserSchema,
  ListSessionsQuerySchema,
  ListUsersQuerySchema,
  PageQuerySchema,
  PermissionsSchema,
  RoleSchema,
  SetPasswordSchema,
  StatusSchema,
} from "$/lib/validations/admin-validations";
import { protectedAdmin } from "$/pre-processor";
import Elysia from "elysia";

// The only routes that read across users; they never return anyone's amounts.
export const adminController = new Elysia({
  name: "admin_controller",
  prefix: "/admin",
})
  .use(protectedAdmin)
  .get("/me", async ({ user }) => ok(await adminRoleService.access(user)))
  .get("/overview", async () => ok(await adminOverview()))
  .get(
    "/users",
    async ({ user, query }) => ok(await adminService.users(user, query)),
    { query: ListUsersQuerySchema },
  )
  .post(
    "/users",
    async ({ user, body }) => {
      const created = await adminService.createUser(user, body);
      return ok(created, `Created @${created.username}`);
    },
    { body: CreateUserSchema },
  )
  .get(
    "/users/:id",
    async ({ user, params, token }) =>
      ok(await adminService.user(user, params.id, token)),
    { params: AdminIdParams },
  )
  .delete(
    "/users/:id/sessions",
    async ({ user, params, token }) =>
      ok(
        null,
        await adminSessionService.revokeAllSessions(user, params.id, token),
      ),
    { params: AdminIdParams },
  )
  .get(
    "/sessions",
    async ({ user, query, token }) =>
      ok(await adminSessionService.sessions(user, query, token)),
    { query: ListSessionsQuerySchema },
  )
  .delete(
    "/sessions/:id",
    async ({ user, params }) =>
      ok(null, await adminSessionService.revokeSession(user, params.id)),
    { params: AdminIdParams },
  )
  .patch(
    "/users/:id/role",
    async ({ user, params, body }) =>
      ok(null, await adminRoleService.setRole(user, params.id, body.role)),
    { params: AdminIdParams, body: RoleSchema },
  )
  .patch(
    "/users/:id/status",
    async ({ user, params, body }) =>
      ok(null, await adminService.setStatus(user, params.id, body.status)),
    { params: AdminIdParams, body: StatusSchema },
  )
  .post(
    "/users/:id/password",
    async ({ user, params, body }) =>
      ok(null, await adminService.setPassword(user, params.id, body.password)),
    { params: AdminIdParams, body: SetPasswordSchema },
  )
  .get(
    "/activity",
    async ({ user, query }) =>
      ok(await adminService.activity(user, query.page)),
    { query: PageQuerySchema },
  )
  .patch(
    "/users/:id",
    async ({ user, params, body }) =>
      ok(null, await adminService.editUser(user, params.id, body)),
    { params: AdminIdParams, body: EditUserSchema },
  )
  .delete(
    "/users/:id",
    async ({ user, params, body }) =>
      ok(null, await adminService.deleteUser(user, params.id, body.confirm)),
    { params: AdminIdParams, body: DeleteUserSchema },
  )
  .put(
    "/users/:id/permissions",
    async ({ user, params, body }) => {
      const { permissions, username } = await adminRoleService.setPermissions(
        user,
        params.id,
        body.permissions,
      );
      return ok(permissions, `Permissions saved for @${username}`);
    },
    { params: AdminIdParams, body: PermissionsSchema },
  )
  .post(
    "/users/:id/master",
    async ({ user, params }) =>
      ok(null, await adminRoleService.transferMaster(user, params.id)),
    { params: AdminIdParams },
  );
