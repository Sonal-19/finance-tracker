import { load } from "./load";

/** ios/ScanButton: only a native view (`FtScanButton`, used through
 * `requireNativeView` in components/scan-button.tsx). Non-null when this
 * build has it. */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- no functions, only the view; check-native reads this shape
export type FtScanButtonModule = {
  // No functions: the module is its view.
};

export const FtScanButton = load<FtScanButtonModule>("FtScanButton");
