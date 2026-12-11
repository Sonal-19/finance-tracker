import { load } from "./load";

/** Error correction: H survives a logo over the centre. */
export type QrLevel = "L" | "M" | "Q" | "H";

/** ios/Qr, android/…/qr. */
export type FtQrModule = {
  /** The symbol without its quiet zone: one "0"/"1" string per row, top to bottom. */
  rows(text: string, level: QrLevel): string[];
};

export const FtQr = load<FtQrModule>("FtQr");
