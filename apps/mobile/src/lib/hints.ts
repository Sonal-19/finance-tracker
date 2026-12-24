import { useIsFocused } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { useEffect, useState } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type HintKey = "txn-swipe" | "chat-reply";

type Hints = {
  seen: Partial<Record<HintKey, true>>;
  see: (key: HintKey) => void;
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

const claimed = new Set<HintKey>();

export function useHint(key: HintKey, on = true) {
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

export function resetHints() {
  claimed.clear();
  useHints.getState().reset();
}
