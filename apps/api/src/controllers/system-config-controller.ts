import Elysia from "elysia";
import { lacks } from "$/lib/services/admin-access-service";
import { systemConfigService } from "$/lib/services/system-config-service";
import { fail, ok } from "$/lib/utils";
import { UpdateSystemConfigSchema } from "$/lib/validations/system-config-validations";
import { protectedAdmin } from "$/pre-processor";

export const systemConfigController = new Elysia({
  name: "system_config_controller",
  prefix: "/admin/system-config",
})
  .use(protectedAdmin)
  // Reading the config needs the same grant as changing it.
  .onBeforeHandle(async ({ user, status }) => {
    const missing = await lacks(user, "system_config.edit");
    if (missing) return status(403, fail(missing));
  })
  .get("/", () => ok(systemConfigService.SYSTEM_CONFIG))
  .patch(
    "/",
    async ({ user, body }) =>
      ok(await systemConfigService.save(body, user.id), "System config saved"),
    { body: UpdateSystemConfigSchema },
  );
