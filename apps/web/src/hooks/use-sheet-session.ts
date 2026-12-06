import { useState } from "react";

/**
 * For a sheet opened with a value (`Category | "new" | null`, `open`…):
 * `shown` is the last value it opened with, so the content stays on screen
 * while the sheet animates closed, and `session` changes on every opening.
 * Key the form with `session` so each opening starts fresh, even when the
 * same value is opened again before the old form has unmounted.
 */
export function useSheetSession<T>(value: T | null | undefined | false) {
  const open = value != null && value !== false;
  const [state, setState] = useState({
    open,
    shown: open ? (value as T) : null,
    session: open ? 1 : 0,
  });
  if (open !== state.open || (open && value !== state.shown))
    setState((s) => ({
      open,
      shown: open ? (value as T) : s.shown,
      session: open ? s.session + 1 : s.session,
    }));
  return { open, shown: state.shown, session: state.session };
}
