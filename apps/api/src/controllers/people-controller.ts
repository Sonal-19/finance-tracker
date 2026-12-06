import Elysia from "elysia";
import { peopleService } from "$/lib/services/people-service";
import { ok } from "$/lib/utils";
import { IdParams } from "$/lib/validations/_common";
import {
  CreatePersonSchema,
  TagUsernameSchema,
  UpdatePersonSchema,
} from "$/lib/validations/people-validations";
import { protectedUser } from "$/pre-processor";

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
  /** Tag a platform user by exact @username: creates (or returns) the person linked to them. */
  .post(
    "/link",
    async ({ user, body }) => {
      const { person, message } = await peopleService.link(user, body.username);
      return ok(person, message);
    },
    { body: TagUsernameSchema },
  )
  /** Tag someone already in the user's people; their past splits are shared at once. */
  .post(
    "/:id/link",
    async ({ user, params, body }) => {
      const { person, message } = await peopleService.linkExisting(
        user,
        params.id,
        body.username,
      );
      return ok(person, message);
    },
    { params: IdParams, body: TagUsernameSchema },
  )
  /** Untag: they stop seeing this user's splits and lose their copies. */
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
