import { describe, expect, test } from "bun:test";

import { arrayLiteral } from "./prepared";

describe("arrayLiteral", () => {
  test("ints", () => {
    expect(arrayLiteral([2, 4, 10])).toBe("{2,4,10}");
  });

  test("empty", () => {
    expect(arrayLiteral([])).toBe("{}");
  });

  test("text is quoted and escaped", () => {
    expect(arrayLiteral(['a "q"', "b,c", "back\\slash", "NULL", ""])).toBe(
      '{"a \\"q\\"","b,c","back\\\\slash","NULL",""}',
    );
  });
});
