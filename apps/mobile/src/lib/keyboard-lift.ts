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

/**
 * Bottom padding that keeps a screen's foot (the chat composer) on top of
 * the keyboard, frame by frame, or on the home indicator while it's down.
 *
 * Reanimated only updates the keyboard's height while Android plays the
 * keyboard's slide. When the keyboard goes without one (another window
 * takes focus, like the attach sheet or a photo picker; many phones and
 * keyboards always hide it that way), Reanimated ignores the 0 and keeps
 * the old height in state OPEN for good, which left the composer floating
 * a keyboard's height above the bottom over empty space. React Native's
 * own keyboard events see every hide, so a hide outside a slide drops the
 * height; the next slide or show takes over again.
 */
export function useKeyboardLift() {
  const insets = useSafeAreaInsets();
  const kb = useAnimatedKeyboard();
  /** React Native says the keyboard is down. */
  const down = useSharedValue(!Keyboard.isVisible());

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => {
      down.set(false);
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => {
      down.set(true);
    });
    // Back from the background: the keyboard may have gone meanwhile.
    const app = AppState.addEventListener("change", (s) => {
      if (s === "active") down.set(!Keyboard.isVisible());
    });
    return () => {
      show.remove();
      hide.remove();
      app.remove();
    };
  }, [down]);

  // Back on this screen: the keyboard may have gone on another one.
  useFocusEffect(
    useCallback(() => {
      down.set(!Keyboard.isVisible());
    }, [down]),
  );

  // A slide up starts: it's coming back, follow it from the first frame.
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
