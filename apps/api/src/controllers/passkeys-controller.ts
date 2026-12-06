import Elysia from "elysia";
import { passkeyService } from "$/lib/services/passkey-service";
import { ok } from "$/lib/utils";
import { IdParams } from "$/lib/validations/_common";
import { RegisterPasskeySchema } from "$/lib/validations/passkey-validations";
import { protectedUser } from "$/pre-processor";

/** Self-service passkey management for the logged-in user. Login with a
 * passkey is public and lives in auth-controller. */
export const passkeysController = new Elysia({
  name: "passkeys_controller",
  prefix: "/passkeys",
})
  .use(protectedUser)
  .get("/", async ({ user }) => ok(await passkeyService.overview(user.id)))
  .post("/register/options", async ({ user }) =>
    ok(await passkeyService.registrationOptions(user)),
  )
  .post(
    "/register/verify",
    async ({ user, body }) => {
      await passkeyService.register(user.id, body);
      return ok(null, "Passkey added");
    },
    { body: RegisterPasskeySchema },
  )
  .delete(
    "/:id",
    async ({ user, params }) => {
      await passkeyService.remove(user.id, params.id);
      return ok(null, "Passkey removed");
    },
    { params: IdParams },
  );
