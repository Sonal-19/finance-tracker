import { randomBytes, randomInt } from "node:crypto";

export const AGENT_TOKEN_PREFIX = "fta_";

const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const letters = (n: number) =>
  Array.from({ length: n }, () => LETTERS[randomInt(LETTERS.length)]).join("");

export const hashSecret = (value: string) =>
  new Bun.CryptoHasher("sha256").update(value).digest("hex");

export const newToken = () =>
  AGENT_TOKEN_PREFIX + randomBytes(32).toString("hex");

export const newMatchCode = () => letters(4);

export const newInviteCode = () =>
  ["OWL", letters(4), letters(4), letters(4)].join("-");

export const readInviteCode = (typed: string) =>
  typed
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .replace(/^OWL(.{4})(.{4})(.{4})$/, "OWL-$1-$2-$3");
