import { db } from "$/db";
import { anyOf, p } from "$/db/prepared";
import {
  type ApnsEnvironment,
  devicePushTokensTable,
  pushSubscriptionsTable,
  type SelectDevicePushToken,
} from "$/db/schema";
import { VAPID } from "$/env";
import type { PushChannel } from "$/lib/utils/push-channels";
import { eq, sql } from "drizzle-orm";
import webpush, { WebPushError } from "web-push";

import { apnsService, type SendResult } from "./apns-service";
import { fcmService } from "./fcm-service";

const P = pushSubscriptionsTable;
const D = devicePushTokensTable;

/** What the service worker (`public/push-sw.js`) draws. */
export type PushPayload = {
  title: string;
  body: string;
  /** Same tag = replaces the earlier notification on the device. */
  tag: string;
  /** Opened on tap. */
  url: string;
  /** Android notification channel; "default" when omitted. */
  channel?: PushChannel;
};

/** A reminder older than this is dropped by the push service rather than
 * delivered late to a device that was offline (it's still in the inbox). */
const TTL_SECONDS = 24 * 60 * 60;
/** Parallel sends per batch. */
const CONCURRENCY = 50;

/**
 * Browsers: Web Push with VAPID (no Firebase), as in task-uncle: the
 * browser's own push service holds the message while the device is offline
 * and hands it to our service worker, which draws it.
 * Native app: APNs for iOS (apns-service.ts), FCM for Android
 * (fcm-service.ts), tokens in `device_push_tokens`. The app opens `url`
 * (same path as the web) on tap.
 */
const deviceTokensQuery = db
  .select()
  .from(D)
  .where(eq(D.userId, p("userId")))
  .prepare("push_device_tokens");

const webSubsQuery = db
  .select()
  .from(P)
  .where(eq(P.userId, p("userId")))
  .prepare("push_web_subscriptions");

const dropSubsQuery = db
  .delete(P)
  .where(anyOf(P.id, "ids"))
  .prepare("push_drop_web_subscriptions");

const subsSentQuery = db
  .update(P)
  .set({ lastSuccessAt: sql`now()` })
  .where(anyOf(P.id, "ids"))
  .prepare("push_web_sent");

const dropDevicesQuery = db
  .delete(D)
  .where(anyOf(D.id, "ids"))
  .prepare("push_drop_devices");

const deviceSentQuery = db
  .update(D)
  .set({ lastSuccessAt: sql`now()` })
  .where(anyOf(D.id, "ids"))
  .prepare("push_device_sent");

class PushService {
  readonly enabled = !!(VAPID.publicKey && VAPID.privateKey);

  constructor() {
    if (this.enabled)
      webpush.setVapidDetails(VAPID.subject, VAPID.publicKey, VAPID.privateKey);
    else console.warn("[Push] VAPID keys missing: Web Push is off");
  }

  get publicKey() {
    return this.enabled ? VAPID.publicKey : null;
  }

  /** Sends to every browser and app install of a user; dead subscriptions
   * and tokens are deleted. */
  async sendToUser(userId: number, payloads: PushPayload[]) {
    if (!payloads.length) return { sent: 0, devices: 0 };
    const [web, native] = await Promise.all([
      this.#sendWeb(userId, payloads),
      this.#sendNative(userId, payloads),
    ]);
    return {
      sent: web.sent + native.sent,
      devices: web.devices + native.devices,
    };
  }

  async #sendNative(userId: number, payloads: PushPayload[]) {
    if (!apnsService.enabled && !fcmService.enabled)
      return { sent: 0, devices: 0 };
    const tokens = await deviceTokensQuery.execute({ userId });
    const dead = new Set<number>();
    const sent = new Set<number>();
    /** APNs tokens that turned out to belong to the other Apple server. */
    const moved = new Map<number, ApnsEnvironment>();
    const jobs = tokens.flatMap((t) => payloads.map((p) => ({ t, p })));
    for (let i = 0; i < jobs.length; i += CONCURRENCY) {
      await Promise.all(
        jobs.slice(i, i + CONCURRENCY).map(async ({ t, p }) => {
          const result = await sendNativeOne(t, p, moved);
          if (result === "dead") dead.add(t.id);
          else if (result === "ok") sent.add(t.id);
        }),
      );
    }
    if (dead.size) await dropDevicesQuery.execute({ ids: [...dead] });
    for (const [id, environment] of moved)
      if (!dead.has(id))
        await db.update(D).set({ environment }).where(eq(D.id, id));
    if (sent.size) await deviceSentQuery.execute({ ids: [...sent] });
    return { sent: sent.size, devices: tokens.length - dead.size };
  }

  async #sendWeb(userId: number, payloads: PushPayload[]) {
    if (!this.enabled) return { sent: 0, devices: 0 };
    const subs = await webSubsQuery.execute({ userId });
    const dead: number[] = [];
    const sent: number[] = [];
    const jobs = subs.flatMap((s) => payloads.map((p) => ({ s, p })));
    for (let i = 0; i < jobs.length; i += CONCURRENCY) {
      await Promise.all(
        jobs.slice(i, i + CONCURRENCY).map(async ({ s, p }) => {
          try {
            await webpush.sendNotification(
              {
                endpoint: s.endpoint,
                keys: { p256dh: s.p256dh, auth: s.auth },
              },
              JSON.stringify(p),
              { TTL: TTL_SECONDS, urgency: "high", topic: topicOf(p.tag) },
            );
            sent.push(s.id);
          } catch (err) {
            if (
              err instanceof WebPushError &&
              (err.statusCode === 404 || err.statusCode === 410)
            )
              dead.push(s.id);
            else
              console.error(
                `[Push] send to subscription ${s.id} failed:`,
                err instanceof Error ? err.message : err,
              );
          }
        }),
      );
    }
    if (dead.length) await dropSubsQuery.execute({ ids: [...new Set(dead)] });
    if (sent.length) await subsSentQuery.execute({ ids: [...new Set(sent)] });
    return { sent: sent.length, devices: subs.length - new Set(dead).size };
  }
}

async function sendNativeOne(
  t: SelectDevicePushToken,
  p: PushPayload,
  moved: Map<number, ApnsEnvironment>,
): Promise<SendResult> {
  const data = { url: p.url, tag: p.tag };
  if (t.provider === "apns") {
    const registered = moved.get(t.id) ?? t.environment ?? "production";
    const { result, env } = await apnsService.sendAny(t.token, registered, {
      title: p.title,
      body: p.body,
      collapseId: p.tag,
      ttl: TTL_SECONDS,
      data,
    });
    if (env !== (t.environment ?? "production")) moved.set(t.id, env);
    return result;
  }
  return fcmService.send(t.token, {
    title: p.title,
    body: p.body,
    tag: p.tag,
    ttl: TTL_SECONDS,
    data,
    channel: p.channel ?? "default",
  });
}

/** Push "topic": a newer reminder with the same tag replaces one still
 * waiting at the push service (max 32 URL-safe chars). */
const topicOf = (tag: string) =>
  tag.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) || "reminder";

export const pushService = new PushService();
