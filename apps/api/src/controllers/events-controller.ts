import Elysia from "elysia";
import { eventService } from "$/lib/services/event-service";
import { ok } from "$/lib/utils";
import { IdParams } from "$/lib/validations/_common";
import {
  CreateEventSchema,
  UpdateEventSchema,
} from "$/lib/validations/event-validations";
import { protectedUser } from "$/pre-processor";

export const eventsController = new Elysia({
  name: "events_controller",
  prefix: "/events",
})
  .use(protectedUser)
  .get("/", async ({ user }) => ok(await eventService.list(user.id)))
  .get(
    "/:id",
    async ({ user, params }) =>
      ok(await eventService.detail(user.id, params.id)),
    { params: IdParams },
  )
  .post(
    "/",
    async ({ user, body }) => {
      const { event, message } = await eventService.create(user.id, body);
      return ok(event, message);
    },
    { body: CreateEventSchema },
  )
  .patch(
    "/:id",
    async ({ user, params, body }) =>
      ok(null, await eventService.update(user.id, params.id, body)),
    {
      params: IdParams,
      body: UpdateEventSchema,
    },
  )
  .delete(
    "/:id",
    async ({ user, params }) => {
      await eventService.remove(user.id, params.id);
      return ok(null, "Event deleted (its transactions are kept)");
    },
    { params: IdParams },
  );
