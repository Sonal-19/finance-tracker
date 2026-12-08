import { load } from "./load";

/** android/…/tiles. Android only. */
export type FtTilesModule = {
  /** Android 13+: asks the system to add a Quick Settings tile. */
  addQuickTile(
    which: "add" | "scan",
  ): Promise<"added" | "already" | "declined" | "unsupported">;
};

export const FtTiles = load<FtTilesModule>("FtTiles");
