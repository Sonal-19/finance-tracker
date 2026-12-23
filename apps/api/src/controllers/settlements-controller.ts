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
    async ({ user, body }) => {
      const { message, ...saved } = await settlementService.create(user, body);
      return ok(saved, message);
    },
    { body: CreateSettlementSchema },
  )
  /** "I paid you" waiting for me, and mine waiting for others. */
  .get("/pending", async ({ user }) =>
    ok(await settlementService.pending(user.id)),
  )
  /** The one who was paid says whether the money arrived. */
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
