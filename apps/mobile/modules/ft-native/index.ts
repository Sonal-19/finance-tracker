import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

/** What the Live Activity shows; amounts in paise, like everywhere else. */
export type ActivityState = {
  spentToday: number;
  spentMonth: number;
  budget?: number | null;
  count: number;
  lastTitle?: string | null;
  lastAmount?: number | null;
  lastType?: "credit" | "debit" | null;
};

/** A receipt photo saved upright as JPEG under Documents/receipts. */
export type ReceiptImage = {
  uri: string;
  width: number;
  height: number;
  size: number;
};

/** Vision's reading: words with [left, top, right, bottom] boxes, 0–1. */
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

export type AiStatus =
  | "available"
  | "deviceNotEligible"
  | "appleIntelligenceNotEnabled"
  | "modelNotReady"
  | "unsupported";

type FtNativeModule = {
  setSession(token: string | null, apiUrl: string, group: string): void;
  areActivitiesEnabled(): boolean;
  activeActivityId(): string | null;
  startActivity(title: string, state: ActivityState): Promise<string>;
  updateActivity(state: ActivityState): Promise<boolean>;
  endActivity(): Promise<void>;
  appIcon(): Promise<string | null>;
  setAppIcon(name: string | null): Promise<void>;
  canScanDocuments(): boolean;
  scanDocument(): Promise<ReceiptImage | null>;
  pickPhoto(): Promise<ReceiptImage | null>;
  prepareImage(uri: string): Promise<ReceiptImage>;
  recognizeText(uri: string): Promise<OcrResult>;
  removeReceiptImage(uri: string): void;
  /** Deletes saved receipt photos except these (still queued to upload). */
  sweepReceiptImages(keep: string[]): void;
  /** multipart POST of a file on disk; rejects when there's no answer. */
  uploadFile(
    url: string,
    headers: Record<string, string>,
    fields: Record<string, string>,
    fileUri: string,
    fileName: string,
    mimeType: string,
  ): Promise<{ status: number; body: string }>;
  aiStatus(): AiStatus;
  aiPrewarm(): void;
  /** JSON in ({ text, categories, today }), JSON out, null without the model. */
  aiReadReceipt(input: string): Promise<string | null>;
};

/** null on Android and in builds made before the module existed. */
export const FtNative =
  Platform.OS === "ios"
    ? requireOptionalNativeModule<FtNativeModule>("FtNative")
    : null;
