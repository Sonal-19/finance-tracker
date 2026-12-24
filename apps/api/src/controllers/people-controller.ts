import { peopleService } from "$/lib/services/people-service";
import { ok } from "$/lib/utils";
import { IdParams } from "$/lib/validations/_common";
import {
  CreatePersonSchema,
  TagUsernameSchema,
  UpdatePersonSchema,
} from "$/lib/validations/people-validations";
import { protectedUser } from "$/pre-processor";
import Elysia from "elysia";

export const peopleController = new Elysia({
  name: "people_controller",
  prefix: "/people",
})
  .use(protectedUser)
  .get("/", async ({ user }) => ok(await peopleService.list(user.id)))
  .get(
    "/:id",
    async ({ user, params }) =>
      ok(await peopleService.detail(user.id, params.id)),
    { params: IdParams },
  )
  .post(
    "/",
    async ({ user, body }) => {
      const person = await peopleService.create(user.id, body);
      return ok(person, `${person.name} added`);
    },
    { body: CreatePersonSchema },
  )
  .post(
    "/link",
    async ({ user, body }) => {
      const { person, message } = await peopleService.link(user, body);
      return ok(person, message);
    },
    { body: TagUsernameSchema },
  )
  .post(
    "/:id/link",
    async ({ user, params, body }) => {
      const { person, message } = await peopleService.linkExisting(
        user,
        params.id,
        body,
      );
      return ok(person, message);
    },
    { params: IdParams, body: TagUsernameSchema },
  )
  .delete(
    "/:id/link",
    async ({ user, params }) => {
      const { person, message } = await peopleService.unlink(user, params.id);
      return ok(person, message);
    },
    { params: IdParams },
  )
  .patch(
    "/:id",
    async ({ user, params, body }) =>
      ok(await peopleService.update(user.id, params.id, body), "Saved"),
    {
      params: IdParams,
      body: UpdatePersonSchema,
    },
  )
  .delete(
    "/:id",
    async ({ user, params }) => {
      const person = await peopleService.remove(user, params.id);
      return ok(null, `${person.name} removed`);
    },
    { params: IdParams },
  );
