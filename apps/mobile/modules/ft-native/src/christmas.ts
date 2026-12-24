import { load } from "./load";

export type FtChristmasModule = {
  play(force: boolean): void;
  stop(): void;
};

export const FtChristmas = load<FtChristmasModule>("FtChristmas");
