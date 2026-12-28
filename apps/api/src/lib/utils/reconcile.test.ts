import { describe, expect, test } from "bun:test";

import { reconcileOf } from "./reconcile";

const raw = {
  ledger: { income: "30000", expense: "8600", separate: "-7000" },
  moved: { incoming: "4000", outgoing: "0" },
  open: { opening: "100000" },
  splits: { count: 1, total: "30000", skipped: 0, recorded: "15000" },
  counted: { income: "60000", expense: "8600", archived: "30000" },
};

const total = (xs: { amount: number }[]) =>
  xs.reduce((s, x) => s + x.amount, 0);

describe("reconcileOf", () => {
  const r = reconcileOf(raw);

  test("lines add up to the balance", () => {
    expect(r.balance).toBe(118400);
    expect(total(r.lines)).toBe(r.balance);
  });

  test("gap parts add up to balance minus reports", () => {
    expect(r.reports.net).toBe(51400);
    expect(r.gap.balanceMinusReportsNet).toBe(r.balance - r.reports.net);
    expect(total(r.gap.parts)).toBe(r.gap.balanceMinusReportsNet);
  });

  test("splits show what stays out of transactions", () => {
    expect(r.splits.notInTransactions).toBe(15000);
  });
});
