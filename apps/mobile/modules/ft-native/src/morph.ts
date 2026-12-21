import { load } from "./load";

/** ios/Morph: only a native view (`FtMorph`, used through
 * `requireNativeView` in components/morph.tsx). Non-null when this build
 * has it. */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- no functions, only the view; check-native reads this shape
export type FtMorphModule = {
  // No functions: the module is its view.
};

export const FtMorph = load<FtMorphModule>("FtMorph");
