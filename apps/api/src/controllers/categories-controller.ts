import Elysia from "elysia";
import { categoryService } from "$/lib/services/category-service";
import { ok } from "$/lib/utils";
import { IdParams } from "$/lib/validations/_common";
import {
  CreateCategorySchema,
  DeleteCategoryQuerySchema,
  UpdateCategorySchema,
} from "$/lib/validations/category-validations";
import { protectedUser } from "$/pre-processor";

export const categoriesController = new Elysia({
  name: "categories_controller",
  prefix: "/categories",
})
  .use(protectedUser)
  .get("/", async ({ user }) => ok(await categoryService.list(user.id)))
  .post(
    "/",
    async ({ user, body }) =>
      ok(await categoryService.create(user.id, body), "Category added"),
    {
      body: CreateCategorySchema,
    },
  )
  .patch(
    "/:id",
    async ({ user, params, body }) =>
      ok(
        await categoryService.update(user.id, params.id, body),
        "Category updated",
      ),
    { params: IdParams, body: UpdateCategorySchema },
  )
  .delete(
    "/:id",
    async ({ user, params, query }) => {
      await categoryService.remove(user.id, params.id, query.reassignTo);
      return ok(null, "Category deleted");
    },
    { params: IdParams, query: DeleteCategoryQuerySchema },
  );
