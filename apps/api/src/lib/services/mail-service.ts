import { IS_PROD, U4_SERVICES } from "$/env";

type Reply = {
  success: boolean;
  data?: { id: string; status: "queued" | "sending" | "sent" | "failed" };
  error?: { code: string; message: string };
};

/**
 * Sends through U4 Services (https://apis.u4.lol/docs/services/email), which
 * queues, retries and delivers. The name people see ("SpentOwl") is saved on
 * our account there.
 */
class MailService {
  get configured() {
    return !!U4_SERVICES.key;
  }

  async #call(path: string, init: RequestInit = {}) {
    const response = await fetch(`${U4_SERVICES.url}/v1${path}`, {
      signal: AbortSignal.timeout(15_000),
      ...init,
      headers: {
        authorization: `Bearer ${U4_SERVICES.key}`,
        "content-type": "application/json",
        ...init.headers,
      },
    });
    return { status: response.status, body: (await response.json()) as Reply };
  }

  /** Startup check: logs whether the key works, never throws. */
  async verify() {
    if (!this.configured) {
      if (IS_PROD)
        console.error("[mail] U4SERVICE_API_KEY is not set; emails off");
      return;
    }
    try {
      const { body } = await this.#call("/me");
      if (body.success) console.info("[mail] U4 Services ready");
      else console.error(`[mail] U4 Services refused: ${body.error?.message}`);
    } catch (error) {
      console.error("[mail] U4 Services can't be reached", error);
    }
  }

  /** Returns false when the email could not be sent. In dev without a key it logs instead. */
  async send(to: string, subject: string, text: string, html?: string) {
    if (!this.configured) {
      if (!IS_PROD) {
        console.info(`[mail:dev] to=${to} subject="${subject}"\n${text}`);
        return true;
      }
      console.error("U4SERVICE_API_KEY is not set; cannot send email");
      return false;
    }
    const request = {
      method: "POST",
      body: JSON.stringify({ to, subject, text, html }),
      headers: {
        // Hold the answer until it is sent, so a refused address is known here.
        prefer: "wait=8",
        // The same on both tries: if the first one got through, nothing is sent twice.
        "idempotency-key": crypto.randomUUID(),
      },
    };
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const { status, body } = await this.#call("/email/send", request);
        // Still queued = the receiving server is busy; it is tried again there.
        if (body.success) return body.data?.status !== "failed";
        console.error(`email send failed: ${status} ${body.error?.message}`);
        if (status < 500 && body.error?.code !== "in_progress") return false;
      } catch (error) {
        console.error("email send failed", error);
      }
      if (attempt === 1) await Bun.sleep(1000);
    }
    return false;
  }
}

export const mailService = new MailService();
