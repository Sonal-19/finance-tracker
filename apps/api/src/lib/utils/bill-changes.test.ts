import { expect, test } from "bun:test";

import { billChanges, type BillSnapshot, changeLines } from "./bill-changes";

const owner = { key: "owner", userId: 1, name: "Asha" };
const ravi = { key: "p7", userId: 2, name: "Ravi" };
const kiran = { key: "p9", userId: null, name: "Kiran" };
const bill: BillSnapshot = {
  description: "Dinner",
  total: 100_00,
  date: "2026-12-20",
  method: "equal",
  note: null,
  category: "Food",
  payer: owner,
  shares: [
    { ...owner, amount: 50_00, percent: null },
    { ...ravi, amount: 50_00, percent: null },
  ],
};
const lines = (now: BillSnapshot, meId = 2) =>
  changeLines(billChanges(bill, now), {
    meId,
    amount: (n) => `₹${n / 100}`,
    day: (d) => d,
  }).map((l) => [l.label, l.from, l.to]);

test("nothing changed", () => {
  expect(billChanges(bill, structuredClone(bill))).toEqual([]);
});

test("name, amount, payer, split and shares, old → new", () => {
  expect(
    lines({
      ...bill,
      description: "Dinner at Olive",
      total: 120_00,
      method: "percent",
      payer: ravi,
      shares: [
        { ...owner, amount: 90_00, percent: 75 },
        { ...ravi, amount: 30_00, percent: 25 },
      ],
    }),
  ).toEqual([
    ["Name", "Dinner", "Dinner at Olive"],
    ["Total", "₹100", "₹120"],
    ["Paid by", "Asha", "You"],
    ["Split", "Equally", "By %"],
    ["Asha's share", "₹50", "₹90 (75%)"],
    ["Your share", "₹50", "₹30 (25%)"],
  ]);
});

test("someone added and someone taken off", () => {
  expect(
    lines({
      ...bill,
      note: "BYOB",
      shares: [
        { ...owner, amount: 50_00, percent: null },
        { ...kiran, amount: 50_00, percent: null },
      ],
    }),
  ).toEqual([
    ["You removed", "₹50", null],
    ["Kiran added", null, "₹50"],
    ["Note", null, "BYOB"],
  ]);
});
