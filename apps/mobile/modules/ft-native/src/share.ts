import { load } from "./load";

/** ios/Share, android/…/share. */
export type FtShareModule = {
  /** The system share sheet with a picture (a file URI) and/or a message;
   * resolves whether it was shared (Android can't tell: true once shown). */
  shareImage(uri: string | null, text: string | null): Promise<boolean>;
  /** The photo, PDF or text (`.txt`) shared to SpentOwl (a file name under
   * Documents/SharedReceipts), once; null when none is waiting.
   * @platform android */
  takeSharedImage?(): string | null;
};

export const FtShare = load<FtShareModule>("FtShare");
