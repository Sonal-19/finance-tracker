import { load } from "./load";

export type FtSnapshotModule = {
  capture(viewTag: number, quality: number): Promise<string>;
};

export const FtSnapshot = load<FtSnapshotModule>("FtSnapshot");
