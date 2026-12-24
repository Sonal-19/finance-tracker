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

export type Crop = { quad: Quad; turns: number; auto: boolean };

export type Corners = [number, number][];
export type ScreenRect = { x: number; y: number; w: number; h: number };

export type CropJob = {
  id: number;
  kind: "auto" | "manual" | "undo";
  layer: ReceiptImage;
  from: Corners;
  to: Corners;
  ghost: { uri: string; rect: ScreenRect; turns: number; radius: number };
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
  kept: boolean;
  amount: string;
  note: string;
  date: string;
  categoryId: number | null;
  accountId: number | null;
  original: ReceiptImage | null;
  autoQuad: Quad | null;
  autoPaper: boolean;
  crop: Crop | null;
  cropWords: Word[] | null;
  editing: boolean;
  cropFailed: boolean;
  source: "camera" | "photos" | null;
  upright: { id: number; turns: number; k: number } | null;
  job: CropJob | null;
  hidePhoto: boolean;
  landed: Partial<Record<FieldKey, boolean>>;
  set: (
    patch: Partial<Omit<ScanState, "set" | "reset" | "fill" | "applyAi">>,
  ) => void;
  reset: (image?: ReceiptImage | null) => void;
  fill: (scan: Scan) => void;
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

let handed: { image: ReceiptImage; from: "camera" | "photos" } | null = null;
export function handOffPhoto(image: ReceiptImage, from: "camera" | "photos") {
  handed = { image, from };
}
export function takeHandedPhoto() {
  const h = handed;
  handed = null;
  return h;
}
