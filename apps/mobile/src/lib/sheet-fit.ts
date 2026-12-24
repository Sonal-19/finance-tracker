import {
  type ComponentRef,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Dimensions, Keyboard, type ScrollView } from "react-native";

import { ANDROID } from "./platform";

// Android caps the sheet below the top of the screen, so a taller form is clipped unless its ScrollView is capped too.
export function useSheetFit() {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const [cap, setCap] = useState<number | null>(null);
  const measure = useCallback(() => {
    if (!ANDROID) return;
    ref.current?.measureInWindow?.((_x, y, _w, h) => {
      const screen = Dimensions.get("screen").height;
      const visible = Math.floor(screen - y);
      if (y < 1 || visible < screen * 0.45) return;
      if (h > visible + 1) setCap(visible);
    });
  }, []);
  useEffect(() => {
    if (!ANDROID) return;
    let t = setTimeout(measure, 450);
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
