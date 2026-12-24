import { load } from "./load";

export type QrLevel = "L" | "M" | "Q" | "H";

export type FtQrModule = {
  rows(text: string, level: QrLevel): string[];
};

export const FtQr = load<FtQrModule>("FtQr");
