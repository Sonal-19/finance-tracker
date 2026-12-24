import { load } from "./load";

// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- no functions, only the view; check-native reads this shape
export type FtMorphModule = {
  // No functions: the module is its view.
};

export const FtMorph = load<FtMorphModule>("FtMorph");
