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
  const cap = kbUp ? { maxHeight: sheetBottom - insets.top - 24 } : fitCap;
  const setNoteFocused = (on: boolean) => {
    noteFocused.current = on;
  };
  return { barStyle, kbUp, hidden, cap, setNoteFocused };
}
