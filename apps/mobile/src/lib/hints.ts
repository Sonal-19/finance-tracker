import { useIsFocused } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { useEffect, useState } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/**
 * One-time gesture lessons ("swipe a row to edit or delete", "swipe a
 * message to reply"). Each plays once on this device, on the first place it
 * applies, then never again. Device-only, like `prefs.ts`: it's about this
 * phone's user learning the gestures, not account data.
 */
export type HintKey = "txn-swipe" | "chat-reply";

type Hints = {
  seen: Partial<Record<HintKey, true>>;
  see: (key: HintKey) => void;
  /** Settings → "Show gesture tips again". */
  reset: () => void;
};

export const useHints = create<Hints>()(
  persist(
    (set) => ({
      seen: {},
      see: (key) => set((s) => ({ seen: { ...s.seen, [key]: true } })),
      reset: () => set({ seen: {} }),
    }),
    {
      name: "hints",
      storage: createJSONStorage(() => ({
        getItem: (k) => SecureStore.getItemAsync(k),
        setItem: (k, v) => SecureStore.setItemAsync(k, v),
        removeItem: (k) => SecureStore.deleteItemAsync(k),
      })),
      partialize: ({ seen }) => ({ seen }),
    },
  ),
);

/** Only one row/bubble plays a lesson per run, however many could. */
const claimed = new Set<HintKey>();

/**
 * Whether this component should play `key` now. The first caller to mount
 * (after the store has loaded) gets it; call `done()` when it has played.
 */
export function useHint(key: HintKey, on = true) {
  // Only on the screen in front: tabs stay mounted behind it.
  const enabled = useIsFocused() && on;
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const tryClaim = () => {
      if (!alive || claimed.has(key) || useHints.getState().seen[key]) return;
      claimed.add(key);
      setShow(true);
    };
    if (useHints.persist.hasHydrated()) tryClaim();
    const unsub = useHints.persist.onFinishHydration(tryClaim);
    // "Show gesture tips again": screens that stay mounted (tabs) replay too.
    const unsubReset = useHints.subscribe(tryClaim);
    return () => {
      alive = false;
      unsub();
      unsubReset();
    };
  }, [key, enabled]);
  return {
    show,
    done: () => {
      setShow(false);
      useHints.getState().see(key);
    },
  };
}

/** Settings: play every lesson again (also lets a later row claim one). */
export function resetHints() {
  claimed.clear();
  useHints.getState().reset();
}
