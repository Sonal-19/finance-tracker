import { avatarService } from "$/lib/services/avatar-service";
import { profileService } from "$/lib/services/profile-service";
import { ok } from "$/lib/utils";
import {
  AvatarSchema,
  BlockSchema,
  ChangePasswordSchema,
  DeleteAccountSchema,
  UpdateProfileSchema,
  UpdateUserConfigSchema,
} from "$/lib/validations/profile-validations";
import { protectedUser } from "$/pre-processor";
import Elysia from "elysia";

export const profileController = new Elysia({
  name: "profile_controller",
  prefix: "/profile",
})
  .use(protectedUser)
  .patch(
    "/",
    async ({ user, body }) =>
      ok(await profileService.update(user, body), "Profile updated"),
    { body: UpdateProfileSchema },
  )
  /** The user's preferences (shortcuts, theme, dashboard), defaults filled in. */
  .get("/config", async ({ user }) => ok(await profileService.config(user.id)))
  .patch(
    "/config",
    async ({ user, body }) =>
      ok(await profileService.updateConfig(user.id, body), "Saved"),
    { body: UpdateUserConfigSchema },
  )
  /** Their own photo (`USER_CONFIG.AVATAR`): upload replaces, delete drops it. */
  .get("/avatar", ({ user }) => avatarService.bytes(user.id))
  .post(
    "/avatar",
    async ({ user, body }) =>
      ok(await avatarService.put(user.id, body.file), "Photo saved"),
    { body: AvatarSchema },
  )
  .delete("/avatar", async ({ user }) =>
    ok(await avatarService.remove(user.id), "Photo removed"),
  )
  .get("/blocks", async ({ user }) => ok(await profileService.blocks(user.id)))
  .post(
    "/blocks",
    async ({ user, body }) => {
      await profileService.block(user.id, body.username);
      return ok(null, "Blocked. They can't tag you on splits.");
    },
    { body: BlockSchema },
  )
  .delete(
    "/blocks/:username",
    async ({ user, params }) => {
      await profileService.unblock(user.id, params.username);
      return ok(null, "Unblocked");
    },
    { params: BlockSchema },
  )
  .post(
    "/change-password",
    async ({ user, token, body }) => {
      await profileService.changePassword(
        user,
        token,
        body.currentPassword,
        body.newPassword,
      );
      return ok(null, "Password changed");
    },
    { body: ChangePasswordSchema },
  )
  .delete(
    "/",
    async ({ user, body, cookie }) => {
      await profileService.deleteAccount(user, body.password);
      cookie?.token?.remove();
      return ok(null, "Account deleted");
    },
    { body: DeleteAccountSchema },
  );
