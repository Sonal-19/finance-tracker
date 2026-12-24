import { load } from "./load";

export type FtShareModule = {
  shareImage(uri: string | null, text: string | null): Promise<boolean>;
  /** @platform android */
  takeSharedImage?(): string | null;
};

export const FtShare = load<FtShareModule>("FtShare");
