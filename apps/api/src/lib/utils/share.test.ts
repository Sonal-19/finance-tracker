import { describe, expect, test } from "bun:test";

import {
  sendsPhoto,
  sendsText,
  SHARE_DEFAULTS,
  type SharePrefs,
  shareText,
  shareUpi,
  visibleTxn,
} from "./share";

const fmt = {
  amount: (p: number) => `₹${(p / 100).toFixed(2)}`,
  day: (d: string) => `day(${d})`,
};
const txn = {
  kind: "txn" as const,
  note: "Lunch with team",
  category: "Food",
  amount: 45000,
  type: "debit" as const,
  date: "2026-12-07",
  split: false,
};
const prefs = (p: Partial<SharePrefs> = {}): SharePrefs => ({
  ...SHARE_DEFAULTS,
  ...p,
});

describe("share prefs", () => {
  test("defaults send the picture with everything on it", () => {
    expect(SHARE_DEFAULTS.FORMAT).toBe("photo");
    expect(sendsPhoto("photo") && !sendsText("photo")).toBe(true);
    expect(sendsPhoto("both") && sendsText("both")).toBe(true);
    expect(!sendsPhoto("text") && sendsText("text")).toBe(true);
    expect(visibleTxn(txn, prefs())).toEqual({
      amount: 45000,
      date: "2026-12-07",
      title: "Lunch with team",
      sub: "Food",
    });
  });

  test("hidden fields are left out of the card", () => {
    const v = visibleTxn(
      txn,
      prefs({ AMOUNT: "hidden", DATE: "hidden", NOTE: "hidden" }),
    );
    expect(v).toEqual({ amount: null, date: null, title: "Food", sub: null });
    expect(
      visibleTxn(txn, prefs({ NOTE: "hidden", CATEGORY: "hidden" })).title,
    ).toBe("Expense");
    expect(visibleTxn({ ...txn, note: "  " }, prefs()).title).toBe("Food");
  });

  test("text message follows the same choices", () => {
    expect(shareText(txn, prefs(), fmt)).toBe(
      "Spent ₹450.00: Lunch with team\nFood · day(2026-12-07)\nTracked with SpentOwl · spentowl.com",
    );
    expect(
      shareText(
        txn,
        prefs({ AMOUNT: "hidden", CATEGORY: "hidden", DATE: "hidden" }),
        fmt,
      ),
    ).toBe("Spent: Lunch with team\nTracked with SpentOwl · spentowl.com");
    expect(
      shareText({ ...txn, type: "credit", note: null }, prefs(), fmt),
    ).toBe(
      "Received ₹450.00: Food\nday(2026-12-07)\nTracked with SpentOwl · spentowl.com",
    );
  });

  test("balances name both people, amount optional", () => {
    const b = {
      kind: "balance" as const,
      name: "Asha Rao",
      me: "Ravi K",
      net: 12000,
    };
    expect(shareText(b, prefs(), fmt).split("\n")[0]).toBe(
      "Asha owes Ravi ₹120.00.",
    );
    expect(
      shareText({ ...b, net: -500 }, prefs({ AMOUNT: "hidden" }), fmt).split(
        "\n",
      )[0],
    ).toBe("Ravi owes Asha.");
    expect(
      shareText({ ...b, net: 0, me: null }, prefs(), fmt).split("\n")[0],
    ).toBe("Asha and me are all square.");
  });

  test("UPI QR: only when saved, shown, and not a balance the sharer owes", () => {
    const me = { upiId: " ravi@okaxis ", name: "Ravi K" };
    const b = {
      kind: "balance" as const,
      name: "Asha Rao",
      me: "Ravi K",
      net: 12000,
    };
    expect(shareUpi(txn, prefs(), me)).toEqual({
      id: "ravi@okaxis",
      payeeName: "Ravi K",
      link: "upi://pay?pa=ravi@okaxis&pn=Ravi%20K&cu=INR",
    });
    expect(shareUpi(b, prefs(), me)?.link).toBe(
      "upi://pay?pa=ravi@okaxis&pn=Ravi%20K&cu=INR&am=120.00",
    );
    expect(shareUpi(b, prefs({ AMOUNT: "hidden" }), me)?.link).not.toContain(
      "am=",
    );
    expect(shareUpi({ ...b, net: -500 }, prefs(), me)).toBeNull();
    expect(shareUpi({ ...b, net: 0 }, prefs(), me)).toBeNull();
    expect(shareUpi(txn, prefs({ UPI: "hidden" }), me)).toBeNull();
    expect(shareUpi(txn, prefs(), { upiId: null, name: "Ravi" })).toBeNull();
    const upi = shareUpi(txn, prefs(), me);
    expect(shareText(txn, prefs({ DATE: "hidden" }), fmt, upi)).toBe(
      "Spent ₹450.00: Lunch with team\nFood\nUPI: ravi@okaxis\nTracked with SpentOwl · spentowl.com",
    );
  });
});
