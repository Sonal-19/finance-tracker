import { create } from "zustand";

import type { Currency, Txn, TxnType } from "@/hooks/use-transactions";

export type TxnPrefill = {
  accountId?: number;
  eventId?: number;
  bookId?: number;
  amount?: number;
  note?: string;
  categoryName?: string;
  categoryId?: number;
  date?: string;
  currency?: Currency;
  files?: File[];
};

interface TxnSheetState {
  open: boolean;
  editing: Txn | null;
  defaultType: TxnType;
  prefill: TxnPrefill;
  openNew: (type?: TxnType, prefill?: TxnPrefill) => void;
  openEdit: (t: Txn) => void;
  close: () => void;
}

export const useTxnSheet = create<TxnSheetState>((set) => ({
  open: false,
  editing: null,
  defaultType: "debit",
  prefill: {},
  openNew: (type = "debit", prefill = {}) =>
    set({ open: true, editing: null, defaultType: type, prefill }),
  openEdit: (t) => set({ open: true, editing: t, prefill: {} }),
  close: () => set({ open: false }),
}));
