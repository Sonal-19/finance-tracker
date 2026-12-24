import { IS_PROD, U4_SERVICES } from "$/env";

type Reply = {
  success: boolean;
  data?: { id: string; status: "queued" | "sending" | "sent" | "failed" };
  error?: { code: string; message: string };
};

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
        prefer: "wait=8",
        "idempotency-key": crypto.randomUUID(),
      },
    };
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const { status, body } = await this.#call("/email/send", request);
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
