import { expect, test } from "bun:test";

import { withNewDefaults } from "./user-config-service";

test("an old saved row drops the old dark default but keeps real choices", () => {
  expect(
    withNewDefaults({ THEME: { MODE: "dark", SYSTEM_DARK: "dark" } }),
  ).toEqual({ THEME: { MODE: "dark" } });
});

test("a choice made after the change is kept", () => {
  const row = { THEME: { SYSTEM_DARK: "dark", DEFAULTS_VERSION: 2 } };
  expect(withNewDefaults(row)).toEqual(row);
});
