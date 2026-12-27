import { describe, expect, test } from "bun:test";

import { clientIdOf, text } from "./transaction-import-id";

const row = {
  date: "2026-12-10",
  type: "debit" as const,
  amount: 4500,
  description: "Swiggy  Order ",
};

describe("clientIdOf", () => {
  test("same line, same id, whatever the spacing or case", () => {
    expect(clientIdOf(1, row, 0)).toBe(
      clientIdOf(1, { ...row, description: "swiggy order" }, 0),
    );
    expect(text(row.description)).toBe("swiggy order");
  });

  test("repeats, users and amounts get their own id", () => {
    const id = clientIdOf(1, row, 0);
    expect(clientIdOf(1, row, 1)).not.toBe(id);
    expect(clientIdOf(2, row, 0)).not.toBe(id);
    expect(clientIdOf(1, { ...row, amount: 4501 }, 0)).not.toBe(id);
  });

  test("a bank reference wins over the text", () => {
    const a = { ...row, ref: "UTR9" };
    expect(clientIdOf(1, a, 0)).toBe(
      clientIdOf(1, { ...a, description: "other", amount: 1 }, 3),
    );
  });

  test("looks like a uuid", () => {
    expect(clientIdOf(1, row, 0)).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});
