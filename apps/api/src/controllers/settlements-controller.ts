import { settlementService } from "$/lib/services/settlement-service";
import { ok } from "$/lib/utils";
import { IdParams } from "$/lib/validations/_common";
import { CreateSettlementSchema } from "$/lib/validations/settlement-validations";
import { protectedUser } from "$/pre-processor";
import Elysia from "elysia";

export const settlementsController = new Elysia({
  name: "settlements_controller",
  prefix: "/settlements",
})
  .use(protectedUser)
  .post(
    "/",
    async ({ user, agent, body }) => {
      const { message, ...saved } = await settlementService.create(
        user,
        body,
        agent?.id,
      );
      return ok(saved, message);
    },
    { body: CreateSettlementSchema },
  )
  .get("/pending", async ({ user }) =>
    ok(await settlementService.pending(user.id)),
  )
  .post(
    "/:id/confirm",
    async ({ user, params }) =>
      ok(null, await settlementService.decide(user, params.id, "confirmed")),
    { params: IdParams },
  )
  .post(
    "/:id/reject",
    async ({ user, params }) =>
      ok(null, await settlementService.decide(user, params.id, "rejected")),
    { params: IdParams },
  )
  .delete(
    "/:id",
    async ({ user, params }) => {
      await settlementService.remove(user.id, params.id);
      return ok(null, "Payment removed");
    },
    { params: IdParams },
  );
