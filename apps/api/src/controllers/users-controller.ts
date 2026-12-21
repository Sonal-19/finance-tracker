import { avatarService } from "$/lib/services/avatar-service";
import { userSearchService } from "$/lib/services/user-search-service";
import { ok } from "$/lib/utils";
import {
  UserAvatarParams,
  UserSearchQuery,
} from "$/lib/validations/users-validations";
import { protectedUser } from "$/pre-processor";
import Elysia from "elysia";

/** Other SpentOwl users, as far as anyone signed in may see them. */
export const usersController = new Elysia({
  name: "users_controller",
  prefix: "/users",
})
  .use(protectedUser)
  .get(
    "/search",
    async ({ user, query }) =>
      ok(await userSearchService.search(user.id, query.q)),
    { query: UserSearchQuery },
  )
  /** Their photo, by the id their face carries (a stale id is a 404). */
  .get(
    "/:id/avatar/:photo",
    ({ params }) => avatarService.bytes(params.id, params.photo),
    { params: UserAvatarParams },
  );
