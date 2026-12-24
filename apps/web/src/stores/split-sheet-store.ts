import { create } from "zustand";

export type SplitPrefill = {
  groupId?: number;
  personId?: number;
  fromTransaction?: {
    id: number;
    amount: number;
    date: string;
    categoryId: number;
    note: string | null;
    categoryName: string;
    accountId: number;
    eventId: number | null;
    bookId: number;
  };
};

interface SplitSheetState {
  open: boolean;
  editId: number | null;
  prefill: SplitPrefill;
  openNew: (prefill?: SplitPrefill) => void;
  openEdit: (id: number) => void;
  close: () => void;
}

export const useSplitSheet = create<SplitSheetState>((set) => ({
  open: false,
  editId: null,
  prefill: {},
  openNew: (prefill = {}) => set({ open: true, editId: null, prefill }),
  openEdit: (id) => set({ open: true, editId: id, prefill: {} }),
  close: () => set({ open: false }),
}));
