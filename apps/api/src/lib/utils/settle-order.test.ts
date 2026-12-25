import { describe, expect, test } from "bun:test";

import { type LedgerEntry, paidText, settleInOrder } from "./settle-order";

let at = 0;
const bill = (id: number, amount: number, date = "2026-12-01") => ({
  bill: id,
  amount,
  date,
  at: ++at,
});
const pay = (amount: number): LedgerEntry => ({
  bill: null,
  amount,
  date: "2026-12-20",
  at: ++at,
});
const run = (...e: LedgerEntry[]) => Object.fromEntries(settleInOrder(e));

describe("settleInOrder", () => {
  test("covers the oldest bills first and stops at the amount", () => {
    expect(
      run(
        bill(1, 300, "2026-12-03"),
        bill(2, 200, "2026-12-01"),
        bill(3, 500, "2026-12-05"),
        pay(-400),
      ),
    ).toEqual({ 2: 0, 1: 100, 3: 500 });
  });

  test("the next payment carries on where the last one stopped", () => {
    expect(run(bill(1, 300), bill(2, 200), pay(-100), pay(-250))).toEqual({
      1: 0,
      2: 150,
    });
  });

  test("works the other way round too", () => {
    expect(run(bill(1, -300), bill(2, 200), pay(300))).toEqual({
      1: 0,
      2: 200,
    });
  });

  test("a bill added after the payment stays open, even if dated earlier", () => {
    expect(run(bill(1, 100), pay(-100), bill(2, 50, "2026-11-01"))).toEqual({
      1: 0,
      2: 50,
    });
  });

  test("paying the net clears the bills on both sides", () => {
    expect(run(bill(1, 300), bill(2, -100), pay(-200))).toEqual({
      1: 0,
      2: 0,
    });
  });

  test("an overpayment goes to the next bill", () => {
    expect(run(bill(1, 100), pay(-150), bill(2, 80))).toEqual({ 1: 0, 2: 30 });
  });

  test("a returned overpayment pays nothing", () => {
    expect(run(bill(1, 100), pay(-150), pay(50), bill(2, 80))).toEqual({
      1: 0,
      2: 80,
    });
  });

  test("a bill saved in the same moment as a payment counts as before it", () => {
    const b = bill(1, 100);
    expect(run({ ...pay(-100), at: b.at }, b)).toEqual({ 1: 0 });
  });
});

test("paidText", () => {
  const fmt = (n: number) => `₹${n}`;
  expect(paidText(null, fmt)).toBeNull();
  expect(paidText(0, fmt)).toBe("Paid");
  expect(paidText(40, fmt)).toBe("₹40 left");
});
