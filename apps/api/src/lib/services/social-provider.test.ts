import { afterAll, beforeAll, expect, spyOn, test } from "bun:test";

import { APPLE_SIGN_IN } from "$/env";

import { verifyIdToken } from "./social-provider";

const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
const makeKeys = () =>
  crypto.subtle.generateKey(
    {
      ...algorithm,
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
    },
    true,
    ["sign", "verify"],
  );
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");

let keys: CryptoKeyPair;
let fetchSpy: { mockRestore: () => void };

beforeAll(async () => {
  keys = await makeKeys();
  const jwk = await crypto.subtle.exportKey("jwk", keys.publicKey);
  fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async () =>
    Response.json({ keys: [{ ...jwk, kid: "k1" }] })) as never);
});
afterAll(() => fetchSpy.mockRestore());

const good = () => ({
  iss: "https://appleid.apple.com",
  aud: APPLE_SIGN_IN.appId,
  exp: Math.floor(Date.now() / 1000) + 600,
  sub: "person-1",
  nonce: "n1",
  email: "a@b.co",
  email_verified: "true",
});
async function sign(claims: object, head: object = {}, by = keys.privateKey) {
  const unsigned = `${b64({ alg: "RS256", kid: "k1", ...head })}.${b64(claims)}`;
  const sig = await crypto.subtle.sign(algorithm, by, Buffer.from(unsigned));
  return `${unsigned}.${Buffer.from(sig).toString("base64url")}`;
}
const check = async (token: string) => verifyIdToken("apple", token, "n1");

test("a good token gives the identity", async () => {
  expect(await check(await sign(good()))).toEqual({
    provider: "apple",
    subject: "person-1",
    email: "a@b.co",
    name: null,
    clientId: APPLE_SIGN_IN.appId,
  });
});

test("an unverified email is dropped", async () => {
  const id = await check(await sign({ ...good(), email_verified: false }));
  expect(id.email).toBeNull();
});

test("anything off is refused", async () => {
  const other = await makeKeys();
  const [head, , sig] = (await sign(good())).split(".");
  const bad = [
    await sign({ ...good(), nonce: "n2" }),
    await sign({ ...good(), nonce: undefined }),
    await sign({ ...good(), aud: "someone.else" }),
    await sign({ ...good(), iss: "https://accounts.google.com" }),
    await sign({ ...good(), exp: Math.floor(Date.now() / 1000) - 120 }),
    await sign({ ...good(), sub: undefined }),
    await sign(good(), {}, other.privateKey),
    await sign(good(), { alg: "none" }),
    await sign(good(), { kid: "k2" }),
    `${head}.${b64({ ...good(), sub: "person-2" })}.${sig}`,
    `${head}.${b64(good())}.`,
    "rubbish",
  ];
  for (const token of bad)
    await expect(check(token)).rejects.toThrow(
      "Couldn't confirm your Apple account",
    );
});
