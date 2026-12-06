import Elysia from "elysia";
import { splitGroupService } from "$/lib/services/split-group-service";
import { ok } from "$/lib/utils";
import { IdParams } from "$/lib/validations/_common";
import {
  CreateSplitGroupSchema,
  UpdateSplitGroupSchema,
} from "$/lib/validations/split-group-validations";
import { protectedUser } from "$/pre-processor";

export const splitGroupsController = new Elysia({
  name: "split_groups_controller",
  prefix: "/split-groups",
})
  .use(protectedUser)
  .get("/", async ({ user }) => ok(await splitGroupService.list(user.id)))
  .get(
    "/:id",
    async ({ user, params }) =>
      ok(await splitGroupService.detail(user.id, params.id)),
    {
      params: IdParams,
    },
  )
  .post(
    "/",
    async ({ user, body }) =>
      ok(await splitGroupService.create(user.id, body), "Group created"),
    {
      body: CreateSplitGroupSchema,
    },
  )
  .patch(
    "/:id",
    async ({ user, params, body }) => {
      await splitGroupService.update(user.id, params.id, body);
      return ok(null, "Group updated");
    },
    { params: IdParams, body: UpdateSplitGroupSchema },
  )
  .delete(
    "/:id",
    async ({ user, params }) => {
      await splitGroupService.remove(user.id, params.id);
      return ok(null, "Group deleted (its expenses and balances are kept)");
    },
    { params: IdParams },
  );
