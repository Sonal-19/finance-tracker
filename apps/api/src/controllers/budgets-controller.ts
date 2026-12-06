import Elysia from "elysia";
import { budgetService } from "$/lib/services/budget-service";
import { ok } from "$/lib/utils";
import { IdParams } from "$/lib/validations/_common";
import {
  ListBudgetsQuerySchema,
  SaveBudgetSchema,
} from "$/lib/validations/budget-validations";
import { protectedUser } from "$/pre-processor";

export const budgetsController = new Elysia({
  name: "budgets_controller",
  prefix: "/budgets",
})
  .use(protectedUser)
  .get(
    "/",
    async ({ user, query }) =>
      ok(await budgetService.month(user.id, user.monthlyBudget, query)),
    {
      query: ListBudgetsQuerySchema,
    },
  )
  .put(
    "/",
    async ({ user, body }) =>
      ok(await budgetService.save(user.id, body), "Budget saved"),
    {
      body: SaveBudgetSchema,
    },
  )
  .delete(
    "/:id",
    async ({ user, params }) => {
      await budgetService.remove(user.id, params.id);
      return ok(null, "Budget removed");
    },
    { params: IdParams },
  );
