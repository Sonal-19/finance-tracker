import { load } from "./load";

export type FtClipboardModule = {
  setString(text: string): void;
};

export const FtClipboard = load<FtClipboardModule>("FtClipboard");
