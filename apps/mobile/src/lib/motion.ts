import { Easing, LinearTransition } from "react-native-reanimated";

export const EASE = {
  duration: 380,
  easing: Easing.bezier(0.42, 0, 0.58, 1),
} as const;

export const easeLayout = LinearTransition.duration(EASE.duration).easing(
  EASE.easing,
);
