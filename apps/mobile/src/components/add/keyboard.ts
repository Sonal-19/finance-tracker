import {
  type ComponentRef,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { Keyboard, type ScrollView, useWindowDimensions } from "react-native";
import { useAnimatedKeyboard, useAnimatedStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ANDROID } from "@/lib/platform";

/**
 * Keeps the add sheet's fields and its Save bar clear of the keyboard.
 *
 * iOS: the Save bar rides on the keyboard (Reanimated, frame by frame) and
 * `automaticallyAdjustKeyboardInsets` keeps fields in view.
 *
 * Android: the sheet fits its content and react-native-screens slides it
 * up by the keyboard's height less the nav bar, so its foot stays under
 * the keyboard (`hidden`) and a form taller than the space left can't
 * scroll (Reanimated also reads 0 inside the sheet). While the keyboard is
 * up the form is capped to the space above it (`cap`, so it scrolls) and
 * the Save bar and the last field are lifted clear of the keyboard. With
 * the keyboard down, `fitCap` (`lib/sheet-fit.ts`) applies.
 */
export function useAddKeyboard(
  scroll: RefObject<ComponentRef<typeof ScrollView> | null>,
  fitCap: { maxHeight: number } | null,
) {
  const keyboard = useAnimatedKeyboard();
  const barStyle = useAnimatedStyle(() =>
    ANDROID
      ? {}
      : {
          opacity: keyboard.height.value > 0 ? 1 : 0,
          transform: [{ translateY: -keyboard.height.value }],
        },
  );
  const win = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [kb, setKb] = useState({ height: 0, top: 0 });
  /** The note (last field) is focused: keep the end in view. */
  const noteFocused = useRef(false);
  useEffect(() => {
    if (!ANDROID) return;
    const show = Keyboard.addListener("keyboardDidShow", (e) => {
      setKb({ height: e.endCoordinates.height, top: e.endCoordinates.screenY });
      if (noteFocused.current)
        setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    });
    const hide = Keyboard.addListener("keyboardDidHide", () =>
      setKb({ height: 0, top: 0 }),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, [scroll]);
  const kbUp = ANDROID && kb.height > 0;
  const sheetBottom = win.height - kb.height + insets.bottom;
  const hidden = kbUp ? Math.max(0, sheetBottom - kb.top) : 0;
  // The sheet keeps a strip under the status bar.
  const cap = kbUp ? { maxHeight: sheetBottom - insets.top - 24 } : fitCap;
  /** Call from the note's focus / blur. */
  const setNoteFocused = (on: boolean) => {
    noteFocused.current = on;
  };
  return { barStyle, kbUp, hidden, cap, setNoteFocused };
}
