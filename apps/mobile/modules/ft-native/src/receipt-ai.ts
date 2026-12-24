import { load } from "./load";

export type AiStatus =
  | "available"
  | "deviceNotEligible"
  | "appleIntelligenceNotEnabled"
  | "modelNotReady"
  | "unsupported";

export type FtReceiptAIModule = {
  aiStatus(): AiStatus;
  aiPrewarm(): void;
  aiReadReceipt(input: string): Promise<string | null>;
};

export const FtReceiptAI = load<FtReceiptAIModule>("FtReceiptAI");
