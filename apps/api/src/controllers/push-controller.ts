import { and, count, eq } from "drizzle-orm";
import Elysia, { t } from "elysia";
import { db } from "$/db";
import {
  apnsEnvironments,
  devicePushTokensTable,
  pushProviders,
  pushSubscriptionsTable,
} from "$/db/schema";
import { apnsService } from "$/lib/services/apns-service";
import { fcmService } from "$/lib/services/fcm-service";
import { pushService } from "$/lib/services/push-service";
import { deliver } from "$/lib/services/reminder-service";
import { fail, ok } from "$/lib/utils";
import { readAppInfo } from "$/lib/utils/device";
import { tEnum } from "$/lib/utils/schema";
import { protectedUser } from "$/pre-processor";

const P = pushSubscriptionsTable;
const D = devicePushTokensTable;

/** Browsers plus app installs that get the user's pushes. */
const deviceCount = async (userId: number) => {
  const [web, native] = await Promise.all([
    db.select({ n: count() }).from(P).where(eq(P.userId, userId)),
    db.select({ n: count() }).from(D).where(eq(D.userId, userId)),
  ]);
  return (web[0]?.n ?? 0) + (native[0]?.n ?? 0);
};

/** Push devices of the logged-in user: browsers (Web Push) and the native
 * app (APNs / FCM tokens). */
export const pushController = new Elysia({
  name: "push_controller",
  prefix: "/push",
})
  .use(protectedUser)
  /** The VAPID public key (null = push is off on this server), and how many
   * of the user's browsers get notifications. */
  .get("/config", async ({ user }) =>
    ok({
      publicKey: pushService.publicKey,
      devices: await deviceCount(user.id),
    }),
  )
  /** Registers (or moves to this account and session) a browser. Called on
   * every app start once permission is granted: subscriptions rotate and a
   * new login is a new session. */
  .post(
    "/devices",
    async ({ user, token, body, headers, status }) => {
      if (!pushService.enabled)
        return status(503, fail("Notifications aren't set up on this server"));
      const values = {
        userId: user.id,
        sessionToken: token,
        endpoint: body.endpoint,
        p256dh: body.keys.p256dh,
        auth: body.keys.auth,
        userAgent: headers["user-agent"]?.slice(0, 300) ?? null,
      };
      await db
        .insert(P)
        .values(values)
        .onConflictDoUpdate({ target: P.endpoint, set: values });
      return ok(
        { devices: await deviceCount(user.id) },
        "Notifications are on for this device",
      );
    },
    {
      body: t.Object({
        endpoint: t.String({ format: "uri", maxLength: 2048 }),
        keys: t.Object({
          p256dh: t.String({ minLength: 20, maxLength: 200 }),
          auth: t.String({ minLength: 8, maxLength: 100 }),
        }),
      }),
    },
  )
  .post(
    "/devices/remove",
    async ({ user, body }) => {
      await db
        .delete(P)
        .where(and(eq(P.userId, user.id), eq(P.endpoint, body.endpoint)));
      return ok(
        { devices: await deviceCount(user.id) },
        "Notifications are off for this device",
      );
    },
    { body: t.Object({ endpoint: t.String({ maxLength: 2048 }) }) },
  )
  /** Registers (or moves to this account and session) an app install's
   * APNs / FCM token. The app calls it on every start once notifications
   * are allowed: tokens rotate and a new login is a new session. */
  .post(
    "/native",
    async ({ user, token, body, headers, status }) => {
      const enabled =
        body.provider === "apns" ? apnsService.enabled : fcmService.enabled;
      if (!enabled)
        return status(503, fail("Notifications aren't set up on this server"));
      if (body.provider === "apns" && !/^[0-9a-f]{64,200}$/i.test(body.token))
        return status(400, fail("That isn't an APNs device token"));
      const app = readAppInfo(headers);
      const values = {
        userId: user.id,
        sessionToken: token,
        provider: body.provider,
        token: body.token,
        environment:
          body.provider === "apns" ? (body.environment ?? "production") : null,
        appVersion: app?.version ?? null,
        appBuild: app?.build ?? null,
      };
      await db
        .insert(D)
        .values(values)
        .onConflictDoUpdate({ target: D.token, set: values });
      return ok(
        { devices: await deviceCount(user.id) },
        "Notifications are on for this device",
      );
    },
    {
      body: t.Object({
        provider: tEnum(pushProviders),
        token: t.String({ minLength: 32, maxLength: 4096 }),
        /** APNs only: which Apple server issued the token. */
        environment: t.Optional(tEnum(apnsEnvironments)),
      }),
    },
  )
  .post(
    "/native/remove",
    async ({ user, body }) => {
      await db
        .delete(D)
        .where(and(eq(D.userId, user.id), eq(D.token, body.token)));
      return ok(
        { devices: await deviceCount(user.id) },
        "Notifications are off for this device",
      );
    },
    { body: t.Object({ token: t.String({ maxLength: 4096 }) }) },
  )
  /** A test notification to the inbox and every browser with push on. */
  .post("/test", async ({ user }) => {
    await deliver({
      userId: user.id,
      kind: "test",
      url: "/reminders",
      dedupeKey: `test:${Date.now()}`,
      title: "🔔 Test from Finance Tracker",
      body: "Reminders reach this device even when the app is closed.",
    });
    const devices = await deviceCount(user.id);
    return ok(
      { devices },
      devices
        ? `Test sent to ${devices} device${devices > 1 ? "s" : ""}`
        : "Test added to your notifications (no device has push on)",
    );
  });
