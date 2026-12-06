import Elysia from "elysia";
import { pushDeviceService } from "$/lib/services/push-device-service";
import { ok } from "$/lib/utils";
import { readAppInfo } from "$/lib/utils/device";
import {
  BrowserSubscriptionSchema,
  NativeTokenSchema,
  RemoveBrowserSchema,
  RemoveNativeSchema,
} from "$/lib/validations/push-validations";
import { protectedUser } from "$/pre-processor";

const ON = "Notifications are on for this device";
const OFF = "Notifications are off for this device";

/** Push devices of the logged-in user: browsers (Web Push) and the native
 * app (APNs / FCM tokens). */
export const pushController = new Elysia({
  name: "push_controller",
  prefix: "/push",
})
  .use(protectedUser)
  .get("/config", async ({ user }) =>
    ok(await pushDeviceService.config(user.id)),
  )
  .post(
    "/devices",
    async ({ user, token, body, headers }) =>
      ok(
        {
          devices: await pushDeviceService.addBrowser(
            user.id,
            token,
            body,
            headers["user-agent"],
          ),
        },
        ON,
      ),
    { body: BrowserSubscriptionSchema },
  )
  .post(
    "/devices/remove",
    async ({ user, body }) =>
      ok(
        {
          devices: await pushDeviceService.removeBrowser(
            user.id,
            body.endpoint,
          ),
        },
        OFF,
      ),
    { body: RemoveBrowserSchema },
  )
  .post(
    "/native",
    async ({ user, token, body, headers }) =>
      ok(
        {
          devices: await pushDeviceService.addNative(
            user.id,
            token,
            body,
            readAppInfo(headers),
          ),
        },
        ON,
      ),
    { body: NativeTokenSchema },
  )
  .post(
    "/native/remove",
    async ({ user, body }) =>
      ok(
        { devices: await pushDeviceService.removeNative(user.id, body.token) },
        OFF,
      ),
    { body: RemoveNativeSchema },
  )
  /** A test notification to the inbox and every device with push on. */
  .post("/test", async ({ user }) => {
    const devices = await pushDeviceService.test(user.id);
    return ok(
      { devices },
      devices
        ? `Test sent to ${devices} device${devices > 1 ? "s" : ""}`
        : "Test added to your notifications (no device has push on)",
    );
  });
