import type { Quad } from "$/lib/utils/crop";
import { create } from "zustand";

import { fromAmount } from "@/lib/format";
import type { AiPatch, Scan, Word } from "@/lib/receipt";
import { toYmd } from "@/lib/ymd";

import type { ReceiptImage } from "../../modules/ft-native";

export type ScanPhase =
  | "pick"
  | "turning"
  | "reading"
  | "found"
  | "cropping"
  | "thinking"
  | "review"
  | "saved"
  | "error";

export type FieldKey = "amount" | "merchant" | "date";

/** A crop of `original`: corners on the photo turned `turns` times. */
export type Crop = { quad: Quad; turns: number; auto: boolean };

/** Four points on screen, clockwise from top-left. */
export type Corners = [number, number][];
export type ScreenRect = { x: number; y: number; w: number; h: number };

/**
 * One crop animation for `CropFx` to play (`components/scan/crop-fx.tsx`).
 * `layer` is the photo that moves, from `from` to `to`; `commit` swaps the
 * real photo (hidden while it plays); `done` ends it.
 */
export type CropJob = {
  id: number;
  kind: "auto" | "manual" | "undo";
  layer: ReceiptImage;
  from: Corners;
  to: Corners;
  /** the photo under the layer: fades out (auto/manual) or in (undo) */
  ghost: { uri: string; rect: ScreenRect; turns: number; radius: number };
  /** a black screen under it all (leaving the crop editor) */
  backdrop: boolean;
  commit: () => void;
  done: () => void;
};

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
  /** the photo as read, before any crop; crops always start from it */
  original: ReceiptImage | null;
  /** the best guess at where the bill is on `original` (paper or text) */
  autoQuad: Quad | null;
  /** `autoQuad` is the paper's own edges (the only guess applied without
   * asking; a box around the text can cut a screenshot short) */
  autoPaper: boolean;
  crop: Crop | null;
  /** the scan's words moved onto the cropped photo (null: `scan.words`) */
  cropWords: Word[] | null;
  /** the crop editor is open */
  editing: boolean;
  cropFailed: boolean;
  /** where the photo came from (the document camera crops by itself) */
  source: "camera" | "photos" | null;
  /** the photo was turned upright: it swings round from how it was */
  upright: { id: number; turns: number; k: number } | null;
  /** a crop animation playing */
  job: CropJob | null;
  /** the real photo is hidden while the animation stands in for it */
  hidePhoto: boolean;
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
  original: null,
  autoQuad: null,
  autoPaper: false,
  crop: null,
  cropWords: null,
  editing: false,
  cropFailed: false,
  job: null,
  hidePhoto: false,
  source: null as "camera" | "photos" | null,
  upright: null,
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
    set({
      ...blank(),
      image,
      original: image,
      phase: image ? "reading" : "pick",
    }),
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

/**
 * A photo taken before the scan screen opened (`openScan` picks first, so
 * cancelling leaves you where you were). The screen takes it once.
 */
let handed: { image: ReceiptImage; from: "camera" | "photos" } | null = null;
export function handOffPhoto(image: ReceiptImage, from: "camera" | "photos") {
  handed = { image, from };
}
export function takeHandedPhoto() {
  const h = handed;
  handed = null;
  return h;
}
