import { load } from "./load";

/** ios/Sounds, android/…/sounds. */
export type FtSoundsModule = {
  /** A short interface sound: silent in silent mode, mixed over music. */
  playSound(name: "income" | "expense"): void;
};

export const FtSounds = load<FtSoundsModule>("FtSounds");
