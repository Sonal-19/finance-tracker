import { load } from "./load";

/** ios/Christmas, android/…/christmas. */
export type FtChristmasModule = {
  /** Plays the 3D Christmas scene over the app (trees rise, gifts pop up,
   * it all sinks away after ~9 s; touches pass through). `force` plays it
   * under Reduce Motion / Remove animations too. */
  play(force: boolean): void;
  /** Fades it out early. */
  stop(): void;
};

export const FtChristmas = load<FtChristmasModule>("FtChristmas");
