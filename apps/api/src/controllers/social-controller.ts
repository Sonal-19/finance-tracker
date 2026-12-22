import { socialAuthService } from "$/lib/services/social-auth-service";
import { ok } from "$/lib/utils";
import {
  SocialProofSchema,
  SocialProviderParams,
} from "$/lib/validations/social-validations";
import { protectedUser } from "$/pre-processor";
import Elysia from "elysia";

/** The signed-in user's linked Apple / Google accounts. Signing in with
 * them is public and lives in auth-controller. */
export const socialController = new Elysia({
  name: "social_controller",
  prefix: "/social",
})
  .use(protectedUser)
  .get("/", async ({ user }) => ok(await socialAuthService.overview(user.id)))
  .post(
    "/",
    async ({ user, body }) => {
      const provider = await socialAuthService.link(user.id, body);
      return ok(null, `${provider} linked. You can sign in with it now`);
    },
    { body: SocialProofSchema },
  )
  .delete(
    "/:provider",
    async ({ user, params }) => {
      const provider = await socialAuthService.unlink(user, params.provider);
      return ok(null, `${provider} unlinked`);
    },
    { params: SocialProviderParams },
  );
