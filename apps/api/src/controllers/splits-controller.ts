import { decideSharedSplit } from "$/lib/services/split-agreement-service";
import { splitService } from "$/lib/services/split-service";
import { splitTaggingService } from "$/lib/services/split-tagging-service";
import { ok } from "$/lib/utils";
import { IdParams } from "$/lib/validations/_common";
import {
  CreateSplitSchema,
  ListSplitsQuerySchema,
  SplitDecisionSchema,
  UpdateSplitSchema,
} from "$/lib/validations/split-validations";
import { protectedUser } from "$/pre-processor";
import Elysia from "elysia";

export const splitsController = new Elysia({
  name: "splits_controller",
  prefix: "/splits",
})
  .use(protectedUser)
  .get(
    "/",
    async ({ user, query }) => ok(await splitService.list(user.id, query)),
    { query: ListSplitsQuerySchema },
  )
  /** Splits other users tagged me on (read-only). */
  .get("/shared", async ({ user }) =>
    ok(await splitTaggingService.sharedWith(user.id)),
  )
  /** Add my share to my expenses or not; also how I agree to a bill that waits for me. */
  .put(
    "/shared/:id/decision",
    async ({ user, params, body }) =>
      ok(
        { decision: body.decision },
        await decideSharedSplit(user, params.id, body),
      ),
    { params: IdParams, body: SplitDecisionSchema },
  )
  .get("/summary", async ({ user }) => ok(await splitService.summary(user.id)))
  .get(
    "/:id",
    async ({ user, params }) =>
      ok(await splitService.mustGet(user.id, params.id)),
    { params: IdParams },
  )
  .post(
    "/",
    async ({ user, body }) =>
      ok(await splitService.create(user, body), "Expense split"),
    {
      body: CreateSplitSchema,
    },
  )
  .put(
    "/:id",
    async ({ user, params, body }) => {
      const { split, message } = await splitService.update(
        user,
        params.id,
        body,
      );
      return ok(split, message);
    },
    { params: IdParams, body: UpdateSplitSchema },
  )
  .delete(
    "/:id",
    async ({ user, params }) => {
      await splitService.remove(user, params.id);
      return ok(null, "Split deleted");
    },
    { params: IdParams },
  );
