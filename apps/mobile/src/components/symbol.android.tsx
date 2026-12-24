import type { SymbolViewProps } from "expo-symbols";
import { Text, View } from "react-native";

import { glyphFor } from "@/lib/glyph";

export type { SFSymbol, SymbolViewProps } from "expo-symbols";

export function SymbolView({
  name,
  size = 24,
  tintColor,
  style,
  fallback,
  type: _type,
  scale: _scale,
  weight: _weight,
  colors: _colors,
  resizeMode: _resizeMode,
  animationSpec: _animationSpec,
  ...rest
}: SymbolViewProps) {
  const sf = typeof name === "string" ? name : name.ios;
  const own = typeof name === "string" ? undefined : name.android;
  const g = glyphFor(sf ?? "", own ?? undefined);
  if (!g) return <>{fallback}</>;
  return (
    <View {...rest} style={[{ width: size, height: size }, style]}>
      <Text
        aria-hidden
        allowFontScaling={false}
        style={{
          fontFamily: g.filled ? "FtSymbolsFilled" : "FtSymbols",
          fontSize: size,
          lineHeight: size,
          color: tintColor ?? undefined,
        }}
      >
        {g.char}
      </Text>
    </View>
  );
}
