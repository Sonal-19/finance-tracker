import { useRef, useState } from "react";

import { haptic } from "./haptics";

type Focusable = { focus: () => void } | null;

export function useSaveGuard<K extends string = string>() {
  const [tried, setTried] = useState(false);
  const refs = useRef<Partial<Record<K, Focusable>>>({});
  return {
    tried,
    ref: (k: K) => (el: Focusable) => {
      refs.current[k] = el;
    },
    need: (field: K, message: string, open?: () => void): Missing<K> => ({
      field,
      message,
      open,
    }),
    error: (k: K, missing: Missing<K> | null) =>
      tried && missing?.field === k ? missing.message : null,
    ok(missing: Missing<K> | null) {
      if (!missing) return true;
      haptic("warning");
      setTried(true);
      setTimeout(() => {
        if (missing.open) missing.open();
        else refs.current[missing.field]?.focus();
      }, 80);
      return false;
    },
    reset: () => setTried(false),
  };
}

export type Missing<K extends string = string> = {
  field: K;
  message: string;
  open?: () => void;
};
