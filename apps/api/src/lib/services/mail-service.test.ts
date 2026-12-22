import { afterAll, beforeEach, expect, test } from "bun:test";

const seen: { headers: Headers; body: Record<string, unknown> }[] = [];
let replies: Response[] = [];
const server = Bun.serve({
  port: 0,
  async fetch(request) {
    seen.push({
      headers: request.headers,
      body: (await request.json()) as Record<string, unknown>,
    });
    return replies.shift() ?? new Response("no reply left", { status: 500 });
  },
});
const { U4_SERVICES } = await import("$/env");
Object.assign(U4_SERVICES, { url: server.url.origin, key: "u4_test_key" });
const { mailService } = await import("./mail-service");

const answer = (status: string) =>
  Response.json({ success: true, data: { id: "1", status } });
const refusal = (status: number, code: string) =>
  Response.json({ success: false, error: { code, message: code } }, { status });
const send = () => mailService.send("a@example.com", "Hi", "text", "<p>x</p>");

beforeEach(() => {
  seen.length = 0;
  replies = [];
});
afterAll(() => server.stop(true));

test("sends once with the key and the message", async () => {
  replies = [answer("sent")];
  expect(await send()).toBe(true);
  expect(seen).toHaveLength(1);
  expect(seen[0]!.headers.get("authorization")).toBe("Bearer u4_test_key");
  expect(seen[0]!.body).toEqual({
    to: "a@example.com",
    subject: "Hi",
    text: "text",
    html: "<p>x</p>",
  });
});

test("queued counts as sent, failed doesn't", async () => {
  replies = [answer("queued"), answer("failed")];
  expect(await send()).toBe(true);
  expect(await send()).toBe(false);
});

test("a server error is tried once more under the same idempotency key", async () => {
  replies = [refusal(503, "service_disabled"), answer("sent")];
  expect(await send()).toBe(true);
  const keys = seen.map((s) => s.headers.get("idempotency-key"));
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toBe(keys[0]!);
});

test("a refusal is not repeated", async () => {
  replies = [refusal(422, "no_sender")];
  expect(await send()).toBe(false);
  expect(seen).toHaveLength(1);
});
