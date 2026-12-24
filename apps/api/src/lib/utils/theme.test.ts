import { expect, test } from "bun:test";

import { colorDistance, contrast } from "./color-math";
import { themeCss } from "./theme";
import { resolvePalette, themeProblems } from "./theme-checks";
import { BASE_PALETTES, THEME_MODES, THEME_PRESETS } from "./theme-tokens";

test("the default palettes have no readability problems", () => {
  for (const mode of THEME_MODES)
    expect(themeProblems(resolvePalette(mode, null), mode)).toEqual([]);
});

test("every accent is readable, and white reads on its hero card", () => {
  for (const mode of THEME_MODES)
    for (const { id } of THEME_PRESETS) {
      const p = resolvePalette(mode, { PRESET: id });
      expect(themeProblems(p, mode)).toEqual([]);
      const css = themeCss(p, mode);
      for (const name of ["--hero", "--hero-end"])
        expect(contrast(css[name]!, "#ffffff")).toBeGreaterThanOrEqual(4.5);
    }
});

test("income is never the same colour as the default accent", () => {
  for (const mode of THEME_MODES) {
    const p = resolvePalette(mode, null);
    expect(colorDistance(p.primary, p.income)).toBeGreaterThan(8);
  }
});

test("fills follow a custom card unless they are set too", () => {
  const card = "#3b1d5a";
  const derived = resolvePalette("dark", null, { DARK: { card } });
  expect(derived.fill).not.toBe(BASE_PALETTES.dark.fill);
  const fill = "#50307a";
  expect(resolvePalette("dark", null, { DARK: { card, fill } }).fill).toBe(
    fill,
  );
});
