import { U4_SERVICES } from "$/env";
import type { OcrPage } from "$/lib/utils/receipt";

// Reads the words in a photo through U4 Services
// (https://apis.u4.lol/docs/services/ocr), with the same key as our emails.

type Reply =
  | {
      success: true;
      data: {
        width: number;
        height: number;
        turns: number;
        words: {
          text: string;
          box: [number, number, number, number];
          line: number | null;
        }[];
      };
    }
  | { success: false; error: { code: string; message: string } };

const FIELDS = "width,height,turns,words.text,words.box,words.line";

export class OcrError extends Error {
  constructor(
    message: string,
    /** worth trying again (busy, timeout) */
    readonly retryable = false,
  ) {
    super(message);
  }
}

class OcrService {
  get configured() {
    return !!U4_SERVICES.key;
  }

  /** Words of one image with normalised boxes. Tried once more when U4 is busy or restarting. */
  async read(data: Uint8Array<ArrayBuffer>, type: string): Promise<OcrPage> {
    if (!this.configured)
      throw new OcrError("Receipt scanning isn't set up on the server");
    const form = new FormData();
    form.set("file", new File([data], "receipt", { type }));
    const request = {
      method: "POST",
      headers: {
        authorization: `Bearer ${U4_SERVICES.key}`,
        // The same on both tries: a photo that was read is not paid for twice.
        "idempotency-key": crypto.randomUUID(),
      },
      body: form,
    };
    for (let attempt = 1; ; attempt++) {
      let status = 0;
      let body: Reply | undefined;
      try {
        const response = await fetch(
          `${U4_SERVICES.url}/v1/ocr/read?fields=${FIELDS}`,
          { ...request, signal: AbortSignal.timeout(60_000) },
        );
        status = response.status;
        body = (await response.json()) as Reply;
      } catch (error) {
        console.error("Receipt OCR failed:", status, error);
        if ((error as Error).name === "TimeoutError")
          throw new OcrError("The scanner took too long. Try again.", true);
      }
      if (body?.success) {
        const { words, ...page } = body.data;
        return {
          ...page,
          words: words.map(({ line, ...word }, i) => ({
            ...word,
            // A word outside every line is a line of its own.
            line: line ?? -1 - i,
          })),
        };
      }
      if (body) console.error("Receipt OCR failed:", status, body.error.code);
      const busy = !body || status === 429 || status >= 500;
      if (busy && status !== 429 && attempt === 1) {
        await Bun.sleep(1000);
        continue;
      }
      throw new OcrError(
        busy
          ? "The scanner is busy. Try again in a minute."
          : "The scanner couldn't read that image",
        busy,
      );
    }
  }
}

export const ocrService = new OcrService();
