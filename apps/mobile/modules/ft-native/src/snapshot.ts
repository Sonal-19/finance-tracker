import { load } from "./load";

/** ios/Snapshot, android/…/snapshot. */
export type FtSnapshotModule = {
  /** Draws the view with this native tag (`findNodeHandle`) into a JPEG in the cache; resolves its file URI. */
  capture(viewTag: number, quality: number): Promise<string>;
};

export const FtSnapshot = load<FtSnapshotModule>("FtSnapshot");
