import { useRef, useState } from "react";

import { haptic } from "./haptics";

type Focusable = { focus: () => void } | null;

/**
 * Save stays tappable on every form: a save with something missing marks
 * that field (`error(field)` → its message once a save was tried) and puts
 * the cursor on it, instead of a dead grey ✓.
 *
 * ```ts
 * const guard = useSaveGuard<"name">();
 * const missing = !name.trim() ? guard.need("name", "Add a name") : null;
 * const submit = () => { if (!guard.ok(missing)) return; … };
 * <Field ref={guard.ref("name")} error={guard.error("name", missing)} … />
 * ```
 *
 * A missing choice that isn't a text field passes `open` to `need` (e.g.
 * opens the picker) instead of a focus.
 */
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
    /** The field's message, once a save was tried and it's what's missing. */
    error: (k: K, missing: Missing<K> | null) =>
      tried && missing?.field === k ? missing.message : null,
    /** True when the form can save; else marks and focuses what's missing. */
    ok(missing: Missing<K> | null) {
      if (!missing) return true;
      haptic("warning");
      setTried(true);
      // After the ✓ press has settled, or the focus doesn't move.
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
