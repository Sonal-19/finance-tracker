import { load } from "./load";

export type FtSoundsModule = {
  playSound(name: "income" | "expense"): void;
};

export const FtSounds = load<FtSoundsModule>("FtSounds");
