import { expect, test } from "bun:test";

import { monthForecast } from "./month-forecast";

test("steady spending carries on at the same pace", () => {
  expect(monthForecast(Array(10).fill(100), 30)).toEqual({
    total: 3000,
    skippedOneOffs: false,
  });
});

test("rent counts once, not every day", () => {
  const days = [18_000, ...Array(9).fill(100)];
  expect(monthForecast(days, 30)).toEqual({
    total: 18_900 + 2000,
    skippedOneOffs: true,
  });
});

test("no estimate too early, with nothing spent, or once the month is over", () => {
  expect(monthForecast([100, 100], 30)).toBeNull();
  expect(monthForecast(Array(10).fill(0), 30)).toBeNull();
  expect(monthForecast(Array(30).fill(100), 30)).toBeNull();
});
