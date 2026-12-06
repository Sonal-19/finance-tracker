import Elysia from "elysia";
import { goalService } from "$/lib/services/goal-service";
import { ok } from "$/lib/utils";
import { IdParams } from "$/lib/validations/_common";
import {
  AddContributionSchema,
  ContributionParams,
  CreateGoalSchema,
  UpdateGoalSchema,
} from "$/lib/validations/goal-validations";
import { protectedUser } from "$/pre-processor";

export const goalsController = new Elysia({
  name: "goals_controller",
  prefix: "/goals",
})
  .use(protectedUser)
  .get("/", async ({ user }) => ok(await goalService.list(user.id)))
  .get(
    "/:id/contributions",
    async ({ user, params }) =>
      ok(await goalService.contributions(user.id, params.id)),
    {
      params: IdParams,
    },
  )
  .post(
    "/",
    async ({ user, body }) =>
      ok(await goalService.create(user.id, body), "Goal created"),
    {
      body: CreateGoalSchema,
    },
  )
  .patch(
    "/:id",
    async ({ user, params, body }) => {
      await goalService.update(user.id, params.id, body);
      return ok(null, "Goal updated");
    },
    { params: IdParams, body: UpdateGoalSchema },
  )
  .delete(
    "/:id",
    async ({ user, params }) => {
      await goalService.remove(user.id, params.id);
      return ok(null, "Goal deleted");
    },
    { params: IdParams },
  )
  .post(
    "/:id/contributions",
    async ({ user, params, body }) =>
      ok(null, await goalService.addContribution(user.id, params.id, body)),
    { params: IdParams, body: AddContributionSchema },
  )
  .delete(
    "/:id/contributions/:cid",
    async ({ user, params }) => {
      await goalService.removeContribution(user.id, params.id, params.cid);
      return ok(null, "Entry removed");
    },
    { params: ContributionParams },
  );
