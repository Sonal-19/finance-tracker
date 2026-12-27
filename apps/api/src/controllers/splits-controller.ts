import { decideSharedSplit } from "$/lib/services/split-agreement-service";
import { splitService } from "$/lib/services/split-service";
import { splitTaggingService } from "$/lib/services/split-tagging-service";
import {
  listSplits,
  mustGetSplit,
  splitSummary,
} from "$/lib/services/split-view";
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
  .get("/", async ({ user, query }) => ok(await listSplits(user.id, query)), {
    query: ListSplitsQuerySchema,
  })
  .get("/shared", async ({ user }) =>
    ok(await splitTaggingService.sharedWith(user.id)),
  )
  .put(
    "/shared/:id/decision",
    async ({ user, params, body }) =>
      ok(
        { decision: body.decision },
        await decideSharedSplit(user, params.id, body),
      ),
    { params: IdParams, body: SplitDecisionSchema },
  )
  .get("/summary", async ({ user }) => ok(await splitSummary(user.id)))
  .get(
    "/:id",
    async ({ user, params }) => ok(await mustGetSplit(user.id, params.id)),
    { params: IdParams },
  )
  .post(
    "/",
    async ({ user, agent, body }) =>
      ok(await splitService.create(user, body, agent?.id), "Expense split"),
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
