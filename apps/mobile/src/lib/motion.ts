import { Easing, LinearTransition } from "react-native-reanimated";

/**
 * The app's one motion curve: UIKit's ease-in-out over about a system
 * morph's time, so things glide into place with no bounce or overshoot
 * (the floating "+" following the tab bar, chart bars, card resizes).
 * Use it instead of springs for anything that shows data.
 */
export const EASE = {
  duration: 380,
  easing: Easing.bezier(0.42, 0, 0.58, 1),
} as const;

/** Layout changes (a card growing, a bar changing width) on `EASE`. */
export const easeLayout = LinearTransition.duration(EASE.duration).easing(
  EASE.easing,
);
