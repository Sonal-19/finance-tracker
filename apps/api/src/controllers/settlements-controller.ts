import Elysia from "elysia";
import { settlementService } from "$/lib/services/settlement-service";
import { ok } from "$/lib/utils";
import { IdParams } from "$/lib/validations/_common";
import { CreateSettlementSchema } from "$/lib/validations/settlement-validations";
import { protectedUser } from "$/pre-processor";

export const settlementsController = new Elysia({
  name: "settlements_controller",
  prefix: "/settlements",
})
  .use(protectedUser)
  .post(
    "/",
    async ({ user, body }) => {
      const { id, message } = await settlementService.create(user.id, body);
      return ok({ id }, message);
    },
    { body: CreateSettlementSchema },
  )
  .delete(
    "/:id",
    async ({ user, params }) => {
      await settlementService.remove(user.id, params.id);
      return ok(null, "Payment removed");
    },
    { params: IdParams },
  );
