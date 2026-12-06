import Elysia from "elysia";
import { fxService } from "$/lib/services/fx-service";
import { ok } from "$/lib/utils";
import { today } from "$/lib/utils/period";
import { FxRateQuerySchema } from "$/lib/validations/fx-validations";
import { protectedUser } from "$/pre-processor";

export const fxController = new Elysia({ name: "fx_controller", prefix: "/fx" })
  .use(protectedUser)
  .get(
    "/rate",
    async ({ query }) =>
      ok(await fxService.forDate(query.currency, query.date ?? today())),
    { query: FxRateQuerySchema },
  );
