import { load } from "./load";

// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- no functions, only the view; check-native reads this shape
export type FtScanButtonModule = {
  // No functions: the module is its view.
};

export const FtScanButton = load<FtScanButtonModule>("FtScanButton");
