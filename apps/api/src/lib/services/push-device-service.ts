import { and, count, eq, sql } from "drizzle-orm";
import { db } from "$/db";
import {
  devicePushTokensTable as D,
  pushSubscriptionsTable as P,
} from "$/db/schema";
import { AppError } from "$/lib/errors";
import type { AppInfo } from "$/lib/utils/device";
import type {
  BrowserSubscription,
  NativeToken,
} from "$/lib/validations/push-validations";
import { apnsService } from "./apns-service";
import { fcmService } from "./fcm-service";
import { pushService } from "./push-service";
import { deliver } from "./reminder-service";

const p = (name: string) => sql.placeholder(name);
const PUSH_OFF = "Notifications aren't set up on this server";

const webCountQuery = db
  .select({ n: count() })
  .from(P)
  .where(eq(P.userId, p("userId")))
  .prepare("push_web_count");
const nativeCountQuery = db
  .select({ n: count() })
  .from(D)
  .where(eq(D.userId, p("userId")))
  .prepare("push_native_count");

/** Where the user's pushes go: browsers (Web Push) and app installs (APNs /
 * FCM tokens). Each belongs to the session that registered it. */
class PushDeviceService {
  /** Browsers plus app installs that get the user's pushes. */
  async count(userId: number) {
    const [[web], [native]] = await Promise.all([
      webCountQuery.execute({ userId }),
      nativeCountQuery.execute({ userId }),
    ]);
    return (web?.n ?? 0) + (native?.n ?? 0);
  }

  /** The VAPID public key (null = push is off on this server). */
  async config(userId: number) {
    return {
      publicKey: pushService.publicKey,
      devices: await this.count(userId),
    };
  }

  /** Registers (or moves to this account and session) a browser. Called on
   * every app start once permission is granted: subscriptions rotate and a
   * new login is a new session. */
  async addBrowser(
    userId: number,
    sessionToken: string,
    body: BrowserSubscription,
    userAgent: string | undefined,
  ) {
    if (!pushService.enabled) throw new AppError(503, PUSH_OFF);
    const values = {
      userId,
      sessionToken,
      endpoint: body.endpoint,
      p256dh: body.keys.p256dh,
      auth: body.keys.auth,
      userAgent: userAgent?.slice(0, 300) ?? null,
    };
    await db
      .insert(P)
      .values(values)
      .onConflictDoUpdate({ target: P.endpoint, set: values });
    return this.count(userId);
  }

  async removeBrowser(userId: number, endpoint: string) {
    await db
      .delete(P)
      .where(and(eq(P.userId, userId), eq(P.endpoint, endpoint)));
    return this.count(userId);
  }

  /** Same as `addBrowser`, for an app install's APNs / FCM token. */
  async addNative(
    userId: number,
    sessionToken: string,
    body: NativeToken,
    app: AppInfo | null,
  ) {
    const enabled =
      body.provider === "apns" ? apnsService.enabled : fcmService.enabled;
    if (!enabled) throw new AppError(503, PUSH_OFF);
    if (body.provider === "apns" && !/^[0-9a-f]{64,200}$/i.test(body.token))
      throw new AppError(400, "That isn't an APNs device token");
    const values = {
      userId,
      sessionToken,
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
    return this.count(userId);
  }

  async removeNative(userId: number, token: string) {
    await db.delete(D).where(and(eq(D.userId, userId), eq(D.token, token)));
    return this.count(userId);
  }

  /** A test notification to the inbox and every device with push on;
   * returns how many devices it went to. */
  async test(userId: number) {
    await deliver({
      userId,
      kind: "test",
      url: "/reminders",
      dedupeKey: `test:${Date.now()}`,
      title: "🔔 Test from SpentOwl",
      body: "Reminders reach this device even when the app is closed.",
    });
    return this.count(userId);
  }
}

export const pushDeviceService = new PushDeviceService();
