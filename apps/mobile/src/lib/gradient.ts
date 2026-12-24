import type { ColorValue, ViewStyle } from "react-native";

export function gradient(
  colors: readonly ColorValue[],
  direction = "to bottom right",
): ViewStyle {
  return {
    backgroundImage: [
      {
        type: "linear-gradient",
        direction,
        colorStops: colors.map((color) => ({ color })),
      },
    ],
  };
}
