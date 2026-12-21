import { FCM } from "$/env";
import type { PushChannel } from "$/lib/utils/push-channels";

import type { SendResult } from "./apns-service";
import { GoogleAuthError, GoogleServiceAccount } from "./google-auth";

/**
 * Firebase Cloud Messaging HTTP v1 (Android app pushes), plain `fetch` with
 * the service-account sign-in from google-auth.ts. iOS doesn't go through
 * here: it talks to APNs directly (apns-service.ts).
 */
export type FcmMessage = {
  title: string;
  body: string;
  /** Same tag = replaces the earlier notification on the device. */
  tag: string;
  ttl: number;
  data: Record<string, string>;
  /** Android notification channel (`$/lib/utils/push-channels`). An app too
   * old to have it shows the push in its fallback channel. */
  channel: PushChannel;
};

class FcmService {
  readonly #google = new GoogleServiceAccount(
    FCM.serviceAccountB64,
    "https://www.googleapis.com/auth/firebase.messaging",
    "FIREBASE_SERVICE_ACCOUNT_KEY_B64",
  );

  get enabled() {
    return !!(FCM.projectId && this.#google.configured);
  }

  async send(token: string, msg: FcmMessage): Promise<SendResult> {
    if (!this.enabled) return "failed";
    const message = {
      token,
      notification: { title: msg.title, body: msg.body },
      data: msg.data,
      android: {
        priority: "high",
        ttl: `${msg.ttl}s`,
        collapse_key: msg.tag.slice(0, 100),
        notification: {
          tag: msg.tag,
          channel_id: msg.channel,
          sound: "default",
        },
      },
    };
    for (let attempt = 0; ; attempt++) {
      let res: Response;
      try {
        res = await fetch(
          `https://fcm.googleapis.com/v1/projects/${FCM.projectId}/messages:send`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${await this.#google.accessToken()}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ message }),
            signal: AbortSignal.timeout(15_000),
          },
        );
      } catch (err) {
        if (attempt === 0 && !(err instanceof GoogleAuthError)) continue;
        console.error("[FCM] send failed:", (err as Error).message);
        return "failed";
      }
      if (res.ok) return "ok";
      const body = (await res.json().catch(() => null)) as {
        error?: { status?: string; message?: string };
      } | null;
      const status = body?.error?.status ?? "";
      // INVALID_ARGUMENT is also a malformed payload: only one that names
      // the token means the token is bad.
      if (
        status === "UNREGISTERED" ||
        status === "NOT_FOUND" ||
        (status === "INVALID_ARGUMENT" &&
          /registration token/i.test(body?.error?.message ?? ""))
      )
        return "dead";
      if (res.status === 401) this.#google.reset();
      if (
        attempt === 0 &&
        (res.status === 401 || res.status === 429 || res.status >= 500)
      ) {
        await Bun.sleep(500);
        continue;
      }
      console.error(
        `[FCM] refused (${res.status}):`,
        status,
        body?.error?.message ?? "",
      );
      return "failed";
    }
  }
}

export const fcmService = new FcmService();
if (!fcmService.enabled)
  console.warn("[Push] FIREBASE_* missing: Android app pushes are off");
