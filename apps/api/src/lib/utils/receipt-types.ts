export type Box = [number, number, number, number];

export type OcrWord = { text: string; box: Box; line: number };

export type OcrPage = {
  width: number;
  height: number;
  words: OcrWord[];
  turns?: number;
};

export type Found<T> = { value: T; words: number[] };

export type AmountCandidate = {
  amount: number;
  label: string | null;
  words: number[];
};

export type ReceiptItem = {
  name: string;
  qty: number | null;
  amount: number | null;
};

export type ReceiptFields = {
  type: "debit" | "credit";
  currency: "INR" | "USD";
  amount: Found<number> | null;
  // "high" must not be overridden by a second opinion (on-device AI).
  confidence: "high" | "low";
  candidates: AmountCandidate[];
  date: Found<string> | null;
  merchant: Found<string> | null;
  items: ReceiptItem[];
  itemWords: number[];
  paymentText: string | null;
  corrections: { from: number; to: number }[];
};
