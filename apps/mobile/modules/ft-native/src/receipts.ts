import { load } from "./load";

/** A receipt photo saved upright as JPEG under Documents/receipts. */
export type ReceiptImage = {
  uri: string;
  width: number;
  height: number;
  size: number;
};

/** The on-device reading: words with [left, top, right, bottom] boxes, 0–1. */
export type OcrResult = {
  width: number;
  height: number;
  words: {
    text: string;
    box: [number, number, number, number];
    line: number;
  }[];
  /** "documents" = RecognizeDocumentsRequest (iOS 26+), else "text". */
  engine: "documents" | "text";
};

/** ios/Receipts, android/…/receipts. */
export type FtReceiptsModule = {
  canScanDocuments(): boolean;
  scanDocument(): Promise<ReceiptImage | null>;
  pickPhoto(): Promise<ReceiptImage | null>;
  /** Files: a PDF (copied as `<uuid>--<name>.pdf`, width/height 0) or an
   * image (saved upright); null when cancelled. */
  pickFile(): Promise<ReceiptImage | null>;
  prepareImage(uri: string): Promise<ReceiptImage>;
  recognizeText(uri: string): Promise<OcrResult>;
  /** The paper's corners on a saved photo: [tlx, tly, trx, try, brx, bry,
   * blx, bly], 0–1 from the top-left, clockwise; null when none is found. */
  detectReceipt(uri: string): Promise<number[] | null>;
  /** Quarter turns clockwise that make the photo upright (0 = already). */
  uprightTurns(uri: string): Promise<number>;
  /** Turns the photo `turns` quarter turns clockwise, flattens the four
   * corners (same order, on the turned photo) and saves it as a new photo. */
  cropImage(uri: string, quad: number[], turns: number): Promise<ReceiptImage>;
  removeReceiptImage(uri: string): void;
  /** Deletes saved receipt photos except these (still queued to upload). */
  sweepReceiptImages(keep: string[]): void;
};

export const FtReceipts = load<FtReceiptsModule>("FtReceipts");
