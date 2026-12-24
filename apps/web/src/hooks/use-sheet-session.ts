import { useState } from "react";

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
