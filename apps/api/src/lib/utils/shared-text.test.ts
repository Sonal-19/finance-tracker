import { describe, expect, test } from "bun:test";

import { readSharedText } from "./shared-text";

const today = "2026-12-24";
const read = (s: string) => readSharedText(s, today);

describe("readSharedText", () => {
  test.each([
    [
      "You paid ₹5,000 to Nirnjan on 24 Dec '26, 06:17 pm",
      { type: "debit", amount: 500000, date: "2026-12-24", note: "Nirnjan" },
    ],
    [
      "ICICI Bank Acct XX123 debited for Rs 240.00 on 05-Dec-26; SWIGGY credited. UPI:634012345678.",
      { type: "debit", amount: 24000, date: "2026-12-05", note: "SWIGGY" },
    ],
    [
      "Rs.1,250.50 spent on HDFC Bank Card x4402 at AMAZON on 2026-12-20. Avl limit: Rs.98,000",
      { type: "debit", amount: 125050, date: "2026-12-20", note: "AMAZON" },
    ],
    [
      "Your a/c XX4402 is credited with INR 787.95 on 23/12/26 from ACME PAYROLL. Avl Bal INR 10,000.00",
      {
        type: "credit",
        amount: 78795,
        date: "2026-12-23",
        note: "ACME PAYROLL",
      },
    ],
    [
      "Sent Rs.75.00 from Kotak Bank AC X1234 to VPA uidai@sbi on 22-12-26.",
      { type: "debit", amount: 7500, date: "2026-12-22", note: "uidai@sbi" },
    ],
  ] as const)("%s", (text, want) => {
    expect(read(text)).toEqual(want);
  });

  test("the balance left is never the amount", () => {
    expect(read("Avl Bal Rs 9,000. Rs 120 paid to Chai Point").amount).toBe(
      12000,
    );
  });

  test("a date still to come is dropped", () => {
    expect(read("₹100 paid to Ram on 30 Dec 2026").date).toBeNull();
  });

  test("plain text and links only fill the note", () => {
    expect(read("Dinner with the team")).toEqual({
      type: "debit",
      amount: null,
      date: null,
      note: "Dinner with the team",
    });
    expect(read("https://www.amazon.in/dp/B0C?ref=x").note).toBe("amazon.in");
    expect(read("Blue kettle\nhttps://shop.example/k").note).toBe(
      "Blue kettle",
    );
  });
});
