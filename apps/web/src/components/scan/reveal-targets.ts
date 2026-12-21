import type { RefObject } from "react";

import type { ReceiptScan } from "@/hooks/use-receipt-scan";

import type { FxTarget } from "./scan-fx";

/** The form fields the scanner fills, as reveal targets. */
export type FieldRefs = {
  amount: RefObject<HTMLInputElement | null>;
  note: RefObject<HTMLInputElement | null>;
  date: RefObject<HTMLDivElement | null>;
  category: RefObject<HTMLButtonElement | null>;
  account: RefObject<HTMLDivElement | null>;
};

/** Which words fly into which field when a scan comes back. */
export function revealTargets(scan: ReceiptScan, refs: FieldRefs): FxTarget[] {
  const words = scan.words;
  const find = (re: RegExp) =>
    words.flatMap((w, i) => (re.test(w.t) ? [i] : []));
  const spotted = scan.category?.reason.match(/“(.+)”/)?.[1];
  return [
    {
      key: "amount",
      words: scan.amount?.words ?? [],
      el: () => refs.amount.current,
    },
    {
      key: "date",
      words: scan.date?.words ?? [],
      el: () => refs.date.current,
    },
    {
      key: "note",
      words: [...(scan.merchant?.words ?? []), ...scan.itemWords],
      el: () => refs.note.current,
    },
    {
      key: "category",
      words: spotted
        ? find(
            new RegExp(
              `^\\W*${spotted.split(/\s+/)[0]!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`,
              "i",
            ),
          ).slice(0, 2)
        : [],
      el: () => refs.category.current,
    },
    {
      key: "account",
      words: scan.account
        ? find(
            /^(?:cash|upi|paytm|gpay|phonepe|bhim|x+\d{4}|\*+\d{4})$/i,
          ).slice(0, 2)
        : [],
      el: () => refs.account.current,
    },
  ];
}
