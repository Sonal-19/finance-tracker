import { db } from "$/db";
import { p } from "$/db/prepared";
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
import { and, count, eq } from "drizzle-orm";

import { apnsService } from "./apns-service";
import { fcmService } from "./fcm-service";
import { pushService } from "./push-service";
import { deliver } from "./reminder-delivery";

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

class PushDeviceService {
  async count(userId: number) {
    const [[web], [native]] = await Promise.all([
      webCountQuery.execute({ userId }),
      nativeCountQuery.execute({ userId }),
    ]);
    return (web?.n ?? 0) + (native?.n ?? 0);
  }

  async config(userId: number) {
    return {
      publicKey: pushService.publicKey,
      devices: await this.count(userId),
    };
  }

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
