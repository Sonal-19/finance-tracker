import { load } from "./load";

export type AiStatus =
  | "available"
  | "deviceNotEligible"
  | "appleIntelligenceNotEnabled"
  | "modelNotReady"
  | "unsupported";

/** ios/Receipts (Foundation Models). iPhone only: Android reads receipts on
 * the API. */
export type FtReceiptAIModule = {
  aiStatus(): AiStatus;
  aiPrewarm(): void;
  /** JSON in ({ text, categories, today }), JSON out, null without the model. */
  aiReadReceipt(input: string): Promise<string | null>;
};

export const FtReceiptAI = load<FtReceiptAIModule>("FtReceiptAI");
