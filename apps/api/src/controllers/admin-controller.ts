import Elysia from "elysia";
import { adminService } from "$/lib/services/admin-service";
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

/** The admin console. The only routes that read across users; they never
 * return anyone's amounts (see admin-service.ts). */
export const adminController = new Elysia({
  name: "admin_controller",
  prefix: "/admin",
})
  .use(protectedAdmin)
  /** The signed-in admin's own access, so the console shows only what works. */
  .get("/me", async ({ user }) => ok(await adminService.access(user)))
  .get("/overview", async () => ok(await adminService.overview()))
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
      ok(null, await adminService.revokeAllSessions(user, params.id, token)),
    { params: AdminIdParams },
  )
  .get(
    "/sessions",
    async ({ user, query, token }) =>
      ok(await adminService.sessions(user, query, token)),
    { query: ListSessionsQuerySchema },
  )
  .delete(
    "/sessions/:id",
    async ({ user, params }) =>
      ok(null, await adminService.revokeSession(user, params.id)),
    { params: AdminIdParams },
  )
  .patch(
    "/users/:id/role",
    async ({ user, params, body }) =>
      ok(null, await adminService.setRole(user, params.id, body.role)),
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
      const { permissions, username } = await adminService.setPermissions(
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
      ok(null, await adminService.transferMaster(user, params.id)),
    { params: AdminIdParams },
  );
