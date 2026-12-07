import { useLayoutEffect, useRef } from "react";

/**
 * A ref that always holds the latest `value`, for callbacks and effects
 * that must not re-subscribe when it changes. Updated in a layout effect,
 * not during render (React Compiler's `react-hooks/refs`), so it is
 * current before any event handler or effect runs.
 */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}
