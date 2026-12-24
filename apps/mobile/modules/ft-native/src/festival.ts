import type { FestivalTheme } from "$/lib/utils/festivals";

import { load } from "./load";

export type FtFestivalModule = {
  play(theme: FestivalTheme, year: number, force: boolean): void;
  stop(): void;
};

export const FtFestival = load<FtFestivalModule>("FtFestival");
