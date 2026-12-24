import type { Currency, TxnType } from "@/hooks/use-transactions";

export type ScanForm = {
  type: TxnType;
  currency: Currency;
  amount: string;
  date: string;
  note: string;
  categoryId: number | null;
  accountId: number | null;
};

export const SYMBOL: Record<Currency, string> = { INR: "₹", USD: "$" };
