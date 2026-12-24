import { useFocusEffect } from "expo-router";
import { useCallback, useEffect } from "react";
import { AppState, Keyboard } from "react-native";
import {
  KeyboardState,
  useAnimatedKeyboard,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export function useKeyboardLift() {
  const insets = useSafeAreaInsets();
  const kb = useAnimatedKeyboard();
  const down = useSharedValue(!Keyboard.isVisible());

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => {
      down.set(false);
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => {
      down.set(true);
    });
    const app = AppState.addEventListener("change", (s) => {
      if (s === "active") down.set(!Keyboard.isVisible());
    });
    return () => {
      show.remove();
      hide.remove();
      app.remove();
    };
  }, [down]);

  useFocusEffect(
    useCallback(() => {
      down.set(!Keyboard.isVisible());
    }, [down]),
  );

  useAnimatedReaction(
    () => kb.state.value,
    (state) => {
      if (state === KeyboardState.OPENING) down.set(false);
    },
  );

  return useAnimatedStyle(() => {
    const sliding =
      kb.state.value === KeyboardState.OPENING ||
      kb.state.value === KeyboardState.CLOSING;
    const height = sliding || !down.get() ? kb.height.value : 0;
    return { paddingBottom: Math.max(height, insets.bottom) };
  });
}
