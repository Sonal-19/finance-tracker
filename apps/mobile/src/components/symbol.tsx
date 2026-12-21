import { SymbolView as Base, type SymbolViewProps } from "expo-symbols";

import { mdFor } from "@/lib/md-symbols";

export type { SFSymbol, SymbolViewProps } from "expo-symbols";

/**
 * `expo-symbols`' SymbolView, but a plain SF Symbol name also draws on
 * Android: it is mapped to a Material Symbol (`lib/md-symbols.ts`). Import
 * this, not `expo-symbols`, everywhere in the app.
 */
export function SymbolView(props: SymbolViewProps) {
  const { name } = props;
  if (process.env.EXPO_OS === "android" && typeof name === "string")
    return <Base {...props} name={{ ios: name, android: mdFor(name) }} />;
  if (
    process.env.EXPO_OS === "android" &&
    typeof name === "object" &&
    name.ios &&
    !name.android
  )
    return <Base {...props} name={{ ...name, android: mdFor(name.ios) }} />;
  return <Base {...props} />;
}
