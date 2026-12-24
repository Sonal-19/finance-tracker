import { load } from "./load";

export type FtTilesModule = {
  addQuickTile(
    which: "add" | "scan",
  ): Promise<"added" | "already" | "declined" | "unsupported">;
};

export const FtTiles = load<FtTilesModule>("FtTiles");
