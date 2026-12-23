import { afterAll, beforeEach, expect, test } from "bun:test";

const seen: { url: URL; headers: Headers; file: File }[] = [];
let replies: Response[] = [];
const server = Bun.serve({
  port: 0,
  async fetch(request) {
    const form = await request.formData();
    seen.push({
      url: new URL(request.url),
      headers: request.headers,
      file: form.get("file") as File,
    });
    return replies.shift() ?? new Response("no reply left", { status: 502 });
  },
});
const { U4_SERVICES } = await import("$/env");
const before = { ...U4_SERVICES };
Object.assign(U4_SERVICES, { url: server.url.origin, key: "u4_test_key" });
const { ocrService } = await import("./ocr-service");

const photo = new Uint8Array([1, 2, 3]);
const read = () => ocrService.read(photo, "image/png");
const words = [
  { text: "Total", box: [0.1, 0.2, 0.3, 0.4], line: 0 },
  { text: "₹718", box: [0.5, 0.2, 0.6, 0.4], line: null },
];
const page = () =>
  Response.json({
    success: true,
    data: { width: 10, height: 20, turns: 3, words },
  });
const refusal = (status: number, code: string) =>
  Response.json({ success: false, error: { code, message: code } }, { status });

beforeEach(() => {
  seen.length = 0;
  replies = [];
});
afterAll(async () => {
  Object.assign(U4_SERVICES, before);
  await server.stop(true);
});

test("uploads the photo and gives back a page the receipt parser takes", async () => {
  replies = [page()];
  expect(await read()).toEqual({
    width: 10,
    height: 20,
    turns: 3,
    words: [
      { text: "Total", box: [0.1, 0.2, 0.3, 0.4], line: 0 },
      { text: "₹718", box: [0.5, 0.2, 0.6, 0.4], line: -2 },
    ],
  });
  expect(seen[0]!.url.pathname).toBe("/v1/ocr/read");
  expect(seen[0]!.headers.get("authorization")).toBe("Bearer u4_test_key");
  expect(await seen[0]!.file.bytes()).toEqual(photo);
});

test("a restart in between is tried once more under the same idempotency key", async () => {
  replies = [new Response("Bad gateway", { status: 502 }), page()];
  expect((await read()).words).toHaveLength(2);
  const keys = seen.map((s) => s.headers.get("idempotency-key"));
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toBe(keys[0]!);
});

test("says whether trying again can help", async () => {
  replies = [refusal(422, "unreadable_image")];
  await expect(read()).rejects.toMatchObject({ retryable: false });
  replies = [refusal(503, "provider_unavailable"), refusal(503, "x")];
  await expect(read()).rejects.toMatchObject({ retryable: true });
  expect(seen).toHaveLength(3);
});
