import { useEffect, useRef } from "react";

import { haptic } from "@/lib/haptics";

export type PressPoint = { x: number; y: number };

/**
 * Long press (touch/pen, ~450 ms without moving) and right-click / the
 * ContextMenu key / Shift+F10 all call `onLongPress`. Android also fires
 * `contextmenu` on a long press; that is swallowed so it opens only once.
 * The tap that ends a long press is cancelled so the row doesn't also open.
 * Scrolling cancels it (the browser sends `pointercancel`).
 *
 * Spread the handlers on the pressable element; give it `select-none` and
 * `[-webkit-touch-callout:none]` so iOS doesn't show its own callout.
 */
export function useLongPress(
  onLongPress: (at: PressPoint) => void,
  { ms = 450, tolerance = 10 } = {},
) {
  const timer = useRef<number | undefined>(undefined);
  const start = useRef<PressPoint | null>(null);
  const fired = useRef(false);
  const cb = useRef(onLongPress);
  cb.current = onLongPress;

  const clear = () => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    start.current = null;
  };
  useEffect(() => clear, []);

  /** `touch`: a click will follow when the finger lifts; swallow it. */
  const fire = (at: PressPoint, touch = false) => {
    fired.current = touch;
    haptic("medium");
    cb.current(at);
  };

  return {
    onPointerDown: (e: React.PointerEvent) => {
      fired.current = false;
      if (e.pointerType === "mouse" || !e.isPrimary) return;
      const at = { x: e.clientX, y: e.clientY };
      start.current = at;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        timer.current = undefined;
        if (start.current) fire(start.current, true);
      }, ms);
    },
    onPointerMove: (e: React.PointerEvent) => {
      const s = start.current;
      if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > tolerance)
        clear();
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onPointerLeave: clear,
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      // Touch long press already handled (or about to be) by the timer.
      if (fired.current || timer.current !== undefined) return;
      clear();
      fire({ x: e.clientX, y: e.clientY });
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
        e.preventDefault();
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
        fire({ x: r.left + r.width / 2, y: r.bottom });
      }
    },
    onClickCapture: (e: React.MouseEvent) => {
      if (fired.current) {
        fired.current = false;
        e.preventDefault();
        e.stopPropagation();
      }
    },
  };
}
