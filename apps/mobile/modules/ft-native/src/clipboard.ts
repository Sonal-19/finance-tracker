import { load } from "./load";

/** ios/Clipboard, android/…/clipboard. */
export type FtClipboardModule = {
  /** Put plain text on the system clipboard. */
  setString(text: string): void;
};

export const FtClipboard = load<FtClipboardModule>("FtClipboard");
