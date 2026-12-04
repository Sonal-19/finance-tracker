import { create } from "zustand";
import { fromAmount } from "@/lib/format";
import type { AiPatch, Scan } from "@/lib/receipt";
import type { ReceiptImage } from "../../modules/ft-native";

export type ScanPhase =
  | "pick"
  | "reading"
  | "found"
  | "thinking"
  | "review"
  | "saved"
  | "error";

export type FieldKey = "amount" | "merchant" | "date";

export const toYmd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

type ScanState = {
  phase: ScanPhase;
  image: ReceiptImage | null;
  scan: Scan | null;
  ai: AiPatch | null;
  error: string;
  /** the photo went with a saved entry, so it must stay on the phone */
  kept: boolean;
  /** the review form, filled from the scan */
  amount: string;
  note: string;
  date: string;
  categoryId: number | null;
  accountId: number | null;
  /** which fields have had their value fly in (they pop in then) */
  landed: Partial<Record<FieldKey, boolean>>;
  set: (
    patch: Partial<Omit<ScanState, "set" | "reset" | "fill" | "applyAi">>,
  ) => void;
  /** a new photo: forget the last scan */
  reset: (image?: ReceiptImage | null) => void;
  /** the parser's guesses into the form */
  fill: (scan: Scan) => void;
  /** the AI's corrections over the form */
  applyAi: (patch: AiPatch) => void;
};

const blank = () => ({
  phase: "pick" as ScanPhase,
  image: null,
  scan: null,
  ai: null,
  error: "",
  kept: false,
  amount: "",
  note: "",
  date: toYmd(new Date()),
  categoryId: null,
  accountId: null,
  landed: {},
});

/**
 * One receipt scan's state, shared by the scan screen's pieces
 * (`components/scan/*`) so none of them pass it down as props. In memory
 * only: the photo is a temp file that's deleted when the screen closes
 * unsaved, so there's nothing worth restoring after a relaunch.
 */
export const useScanStore = create<ScanState>()((set) => ({
  ...blank(),
  set: (patch) => set(patch),
  reset: (image = null) =>
    set({ ...blank(), image, phase: image ? "reading" : "pick" }),
  fill: (scan) =>
    set({
      scan,
      phase: "found",
      amount: scan.fields.amount ? fromAmount(scan.fields.amount.value) : "",
      note: scan.note,
      date: scan.fields.date?.value ?? toYmd(new Date()),
      categoryId: scan.category?.id ?? null,
      accountId: scan.account?.id ?? null,
    }),
  applyAi: (patch) =>
    set((s) => ({
      ai: patch,
      amount: patch.amount ? fromAmount(patch.amount.value) : s.amount,
      note: patch.note ?? patch.merchant?.value ?? s.note,
      date: patch.date?.value ?? s.date,
      categoryId: patch.category?.id ?? s.categoryId,
    })),
}));
