import {
  type ComponentRef,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Dimensions, Keyboard, type ScrollView } from "react-native";

import { ANDROID } from "./platform";

/**
 * Android form sheets are `fitToContents`: react-native-screens sizes the
 * sheet to the ScrollView, but caps the sheet below the top of the screen.
 * A form taller than that cap is clipped at the bottom while the ScrollView
 * still believes it is as tall as its content, so it has nothing to scroll
 * and the lower fields (and Save) can't be reached ("scroll gets stuck").
 *
 * This measures where the sheet's ScrollView starts once it has slid in
 * and, when its content runs past the bottom of the screen, caps it to the
 * part that is on screen, so it scrolls. Pass `ref` to the ScrollView,
 * spread `style` into its style, and call `measure` from
 * `onContentSizeChange` (content that grows later, like a restored draft).
 * No-op on iOS (full-height sheets there).
 */
export function useSheetFit() {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const [cap, setCap] = useState<number | null>(null);
  const measure = useCallback(() => {
    if (!ANDROID) return;
    ref.current?.measureInWindow?.((_x, y, _w, h) => {
      // Edge to edge: the window is the whole screen.
      const screen = Dimensions.get("screen").height;
      const visible = Math.floor(screen - y);
      // y is 0 before the sheet is placed, and a reading taken while
      // something covers the sheet (a modal, the keyboard sliding) can be
      // far off: no clipped form sheet is under half the screen.
      if (y < 1 || visible < screen * 0.45) return;
      // Only when clipped; once capped `h` equals `visible` and it settles.
      if (h > visible + 1) setCap(visible);
    });
  }, []);
  useEffect(() => {
    if (!ANDROID) return;
    // After the sheet's slide-in, like SheetHeader's own measurement.
    let t = setTimeout(measure, 450);
    // Forms focus a field on open: the sheet is slid up by the keyboard
    // then, so measure again once it has gone and the sheet has settled.
    const hide = Keyboard.addListener("keyboardDidHide", () => {
      clearTimeout(t);
      t = setTimeout(measure, 350);
    });
    return () => {
      clearTimeout(t);
      hide.remove();
    };
  }, [measure]);
  return {
    ref,
    measure,
    style: cap !== null ? { maxHeight: cap } : null,
  };
}
