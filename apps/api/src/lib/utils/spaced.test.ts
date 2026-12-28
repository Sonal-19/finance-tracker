import { afterEach, beforeEach, expect, jest, test } from "bun:test";

import { spaced } from "./spaced";

beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

test("runs at once, then queues one run for the end of the gap", () => {
  const run = jest.fn();
  const s = spaced(run, 10_000);
  s.ask();
  expect(run).toHaveBeenCalledTimes(1);
  s.ask();
  s.ask();
  jest.advanceTimersByTime(9_999);
  expect(run).toHaveBeenCalledTimes(1);
  jest.advanceTimersByTime(1);
  expect(run).toHaveBeenCalledTimes(2);
  jest.advanceTimersByTime(60_000);
  expect(run).toHaveBeenCalledTimes(2);
});

test("cancel drops the queued run but keeps the gap", () => {
  const run = jest.fn();
  const s = spaced(run, 10_000);
  s.ask();
  s.ask();
  s.cancel();
  jest.advanceTimersByTime(5_000);
  s.ask();
  expect(run).toHaveBeenCalledTimes(1);
  jest.advanceTimersByTime(5_000);
  expect(run).toHaveBeenCalledTimes(2);
});
