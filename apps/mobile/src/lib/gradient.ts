import type { ColorValue, ViewStyle } from "react-native";

/**
 * A linear gradient as a view's background, drawn by React Native itself
 * (`backgroundImage`, no native module). `direction` is CSS: a keyword such
 * as "to bottom right" (corner to corner, like expo's start 0,0 → end 1,1)
 * or an angle such as "135deg".
 */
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
