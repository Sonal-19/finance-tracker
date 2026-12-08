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
  /** iPhone only (missing on Android). */
  setAppIcon?(name: string | null): Promise<void>;
  canScanDocuments(): boolean;
  scanDocument(): Promise<ReceiptImage | null>;
  pickPhoto(): Promise<ReceiptImage | null>;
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
  /** Android: the photo shared to SpentOwl (a file name under
   * Documents/SharedReceipts), once; null when none is waiting. */
  takeSharedImage?(): string | null;
  /** Android: Google Play's view of a newer version; null when Play can't
   * answer (not installed from Play, offline). */
  appUpdateInfo?(): Promise<{
    available: boolean;
    immediateAllowed: boolean;
    versionCode: number;
  } | null>;
  /** Android: Play's full-screen immediate update (restarts the app). */
  startAppUpdate?(): Promise<"ok" | "cancelled" | "failed" | "unavailable">;
  /** The system share sheet with a picture (a file URI) and/or a message;
   * resolves whether it was shared (Android can't tell: true once shown).
   * Missing in builds made before it existed. */
  shareImage?(uri: string | null, text: string | null): Promise<boolean>;
  /** A short interface sound, silent in silent mode, mixed over music.
   * Missing in builds made before it existed. */
  playSound?(name: "income" | "expense"): void;
  /** Android 13+: asks the system to add a Quick Settings tile. */
  addQuickTile?(
    which: "add" | "scan",
  ): Promise<"added" | "already" | "declined" | "unsupported">;
};

/**
 * iPhone (Swift) and Android (Kotlin, `android/`): same names. On Android
 * the iPhone-only parts answer "not available" (Live Activities, Foundation
 * Models: `aiStatus()` is "unsupported", the API reads receipts instead);
 * `setAppIcon` and `uploadFile` are missing there. null on other platforms
 * and in builds made before the module existed.
 */
export const FtNative =
  Platform.OS === "ios" || Platform.OS === "android"
    ? requireOptionalNativeModule<FtNativeModule>("FtNative")
    : null;
