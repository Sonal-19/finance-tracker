import Elysia from "elysia";
import { recurringRuleService } from "$/lib/services/recurring-rule-service";
import { ok } from "$/lib/utils";
import { IdParams } from "$/lib/validations/_common";
import {
  AcceptRuleShareSchema,
  CreateRuleSchema,
  SetRuleSharesSchema,
  UpdateRuleSchema,
} from "$/lib/validations/recurring-validations";
import { protectedUser } from "$/pre-processor";

export const recurringController = new Elysia({
  name: "recurring_controller",
  prefix: "/recurring",
})
  .use(protectedUser)
  .get("/", async ({ user }) => ok(await recurringRuleService.list(user.id)))
  .get("/shared", async ({ user }) =>
    ok(await recurringRuleService.incoming(user.id)),
  )
  .post(
    "/shared/:id/accept",
    async ({ user, params, body }) =>
      ok(
        { ruleId: await recurringRuleService.accept(user.id, params.id, body) },
        "Added to your recurring entries",
      ),
    { params: IdParams, body: AcceptRuleShareSchema },
  )
  .post(
    "/shared/:id/decline",
    async ({ user, params }) => {
      await recurringRuleService.decline(user.id, params.id);
      return ok(null, "Declined");
    },
    { params: IdParams },
  )
  .put(
    "/:id/shares",
    async ({ user, params, body }) => {
      const { shares, message } = await recurringRuleService.setShares(
        user,
        params.id,
        body,
      );
      return ok(shares, message);
    },
    { params: IdParams, body: SetRuleSharesSchema },
  )
  .post(
    "/",
    async ({ user, body }) => {
      const { id, posted, message } = await recurringRuleService.create(
        user.id,
        body,
      );
      return ok({ id, posted }, message);
    },
    { body: CreateRuleSchema },
  )
  .patch(
    "/:id",
    async ({ user, params, body }) => {
      await recurringRuleService.update(user, params.id, body);
      return ok(null, "Recurring rule updated");
    },
    { params: IdParams, body: UpdateRuleSchema },
  )
  .delete(
    "/:id",
    async ({ user, params }) => {
      await recurringRuleService.remove(user, params.id);
      return ok(null, "Recurring rule deleted (past entries kept)");
    },
    { params: IdParams },
  );
