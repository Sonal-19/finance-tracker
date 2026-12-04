import { createPrivateKey, createSign, type KeyObject } from "node:crypto";
import http2 from "node:http2";
import type { ApnsEnvironment } from "$/db/schema";
import { APNS } from "$/env";

/**
 * Apple Push Notification service, straight to Apple (no Firebase): HTTP/2
 * with a token key (.p8). The provider JWT is reused for 50 minutes (Apple
 * refuses one older than an hour, and one refreshed more than every 20).
 * One HTTP/2 connection per server, kept open and reopened when it drops.
 */
export type SendResult = "ok" | "dead" | "failed";

export type ApnsMessage = {
  title: string;
  body: string;
  /** Same id = replaces the earlier notification on the device (≤64 bytes). */
  collapseId: string;
  /** Seconds after which Apple drops it rather than deliver it late. */
  ttl: number;
  /** Custom keys next to `aps` (the in-app route to open on tap). */
  data: Record<string, string>;
};

const HOSTS: Record<ApnsEnvironment, string> = {
  production: "https://api.push.apple.com",
  sandbox: "https://api.sandbox.push.apple.com",
};

/** Reasons Apple gives for a token that will never work again. */
const DEAD_REASONS = new Set([
  "BadDeviceToken",
  "Unregistered",
  "DeviceTokenNotForTopic",
  "ExpiredToken",
]);

function readKey(): KeyObject | null {
  if (!APNS.keyP8B64 || !APNS.keyId || !APNS.teamId) return null;
  try {
    return createPrivateKey(
      Buffer.from(APNS.keyP8B64, "base64").toString("utf8"),
    );
  } catch {
    console.error("[APNs] APNS_KEY_P8_B64 is not a base64 .p8 key");
    return null;
  }
}

class ApnsService {
  readonly #key = readKey();
  #jwt: { value: string; at: number } | null = null;
  readonly #sessions = new Map<ApnsEnvironment, http2.ClientHttp2Session>();

  get enabled() {
    return this.#key !== null;
  }

  #token() {
    if (this.#jwt && Date.now() - this.#jwt.at < 50 * 60_000)
      return this.#jwt.value;
    const b64 = (o: object) =>
      Buffer.from(JSON.stringify(o)).toString("base64url");
    const unsigned = `${b64({ alg: "ES256", kid: APNS.keyId })}.${b64({
      iss: APNS.teamId,
      iat: Math.floor(Date.now() / 1000),
    })}`;
    const sig = createSign("SHA256")
      .update(unsigned)
      // JWS wants the raw r||s signature, not DER.
      .sign({ key: this.#key as KeyObject, dsaEncoding: "ieee-p1363" })
      .toString("base64url");
    this.#jwt = { value: `${unsigned}.${sig}`, at: Date.now() };
    return this.#jwt.value;
  }

  #session(env: ApnsEnvironment) {
    const open = this.#sessions.get(env);
    if (open && !open.closed && !open.destroyed) return open;
    const session = http2.connect(HOSTS[env]);
    const forget = () => {
      if (this.#sessions.get(env) === session) this.#sessions.delete(env);
    };
    session.on("error", (err) => {
      console.error(`[APNs] ${env} connection error:`, err.message);
      forget();
    });
    session.on("close", forget);
    session.on("goaway", forget);
    // Don't keep the process alive just for an idle push connection.
    session.unref();
    this.#sessions.set(env, session);
    return session;
  }

  /** Sends one alert; "dead" means the token should be deleted. */
  send(
    deviceToken: string,
    env: ApnsEnvironment,
    msg: ApnsMessage,
  ): Promise<SendResult> {
    if (!this.#key) return Promise.resolve("failed");
    const payload = JSON.stringify({
      aps: {
        alert: { title: msg.title, body: msg.body },
        sound: "default",
        "thread-id": msg.collapseId.split(":")[0],
      },
      ...msg.data,
    });
    return new Promise((resolve) => {
      let req: http2.ClientHttp2Stream;
      try {
        req = this.#session(env).request({
          ":method": "POST",
          ":path": `/3/device/${deviceToken}`,
          authorization: `bearer ${this.#token()}`,
          "apns-topic": APNS.topic,
          "apns-push-type": "alert",
          "apns-priority": "10",
          "apns-expiration": String(Math.floor(Date.now() / 1000) + msg.ttl),
          "apns-collapse-id": Buffer.from(msg.collapseId)
            .subarray(0, 64)
            .toString(),
          "content-type": "application/json",
        });
      } catch (err) {
        console.error("[APNs] request failed:", (err as Error).message);
        resolve("failed");
        return;
      }
      let status = 0;
      let body = "";
      req.setTimeout(15_000, () => req.close(http2.constants.NGHTTP2_CANCEL));
      req.on("response", (h) => {
        status = Number(h[":status"]);
      });
      req.setEncoding("utf8");
      req.on("data", (chunk: string) => {
        body += chunk;
      });
      req.on("error", (err) => {
        console.error("[APNs] send failed:", err.message);
        resolve("failed");
      });
      req.on("close", () => {
        if (status === 200) return resolve("ok");
        let reason = "";
        try {
          reason = (JSON.parse(body) as { reason?: string }).reason ?? "";
        } catch {}
        // A stale provider token: make a new one for the next send.
        if (status === 403 && reason === "ExpiredProviderToken")
          this.#jwt = null;
        if (status === 410 || (status === 400 && DEAD_REASONS.has(reason)))
          return resolve("dead");
        if (status)
          console.error(`[APNs] ${env} refused (${status}):`, reason || body);
        resolve("failed");
      });
      req.end(payload);
    });
  }
}

export const apnsService = new ApnsService();
if (!apnsService.enabled)
  console.warn("[Push] APNS_* missing: iOS app pushes are off");
