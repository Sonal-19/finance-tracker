import type { FestivalTheme } from "$/lib/utils/festivals";

import { load } from "./load";

/** ios/Festival, android/…/festival. */
export type FtFestivalModule = {
  /** Plays a festival show over the app (~8 s; touches pass through):
   * New Year fireworks, Diwali diyas, Holi colours or the Eid moon. `year`
   * is the New Year banner's. `force` plays it under Reduce Motion /
   * Remove animations too. */
  play(theme: FestivalTheme, year: number, force: boolean): void;
  /** Fades it out early. */
  stop(): void;
};

export const FtFestival = load<FtFestivalModule>("FtFestival");
