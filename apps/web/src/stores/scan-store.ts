import { create } from "zustand";

export type ScanSource = "camera" | "gallery";

interface ScanState {
  open: boolean;
  session: number;
  file: File | null;
  openScan: (file?: File | null) => void;
  close: () => void;
}

export const useScanStore = create<ScanState>((set) => ({
  open: false,
  session: 0,
  file: null,
  openScan: (file = null) =>
    set((s) => ({ open: true, session: s.session + 1, file })),
  close: () => set({ open: false, file: null }),
}));
