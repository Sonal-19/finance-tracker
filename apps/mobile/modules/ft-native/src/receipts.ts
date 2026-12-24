import { load } from "./load";

export type ReceiptImage = {
  uri: string;
  width: number;
  height: number;
  size: number;
};

export type OcrResult = {
  width: number;
  height: number;
  words: {
    text: string;
    box: [number, number, number, number];
    line: number;
  }[];
  engine: "documents" | "text";
};

export type FtReceiptsModule = {
  canScanDocuments(): boolean;
  scanDocument(): Promise<ReceiptImage | null>;
  pickPhoto(): Promise<ReceiptImage | null>;
  pickFile(): Promise<ReceiptImage | null>;
  prepareImage(uri: string): Promise<ReceiptImage>;
  recognizeText(uri: string): Promise<OcrResult>;
  detectReceipt(uri: string): Promise<number[] | null>;
  uprightTurns(uri: string): Promise<number>;
  cropImage(uri: string, quad: number[], turns: number): Promise<ReceiptImage>;
  removeReceiptImage(uri: string): void;
  sweepReceiptImages(keep: string[]): void;
};

export const FtReceipts = load<FtReceiptsModule>("FtReceipts");
