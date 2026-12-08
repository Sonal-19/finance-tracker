import * as SecureStore from "expo-secure-store";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { SharePrefs } from "$/lib/utils/share";

/**
 * Device-only preferences (the web keeps its equivalents in
 * `USER_CONFIG.GESTURES`). Small, so the Keychain-backed SecureStore is fine.
 */
type Prefs = {
  haptics: boolean;
  /** A chime after adding income or an expense. */
  saveSound: boolean;
  swipe: boolean;
  /** Keep today's spending on the Lock Screen / Dynamic Island. */
  liveActivity: boolean;
  /** Share choices without an account (with one they're in user_config). */
  guestShare: Partial<SharePrefs>;
  set: (patch: Partial<Omit<Prefs, "set">>) => void;
};

export const usePrefs = create<Prefs>()(
  persist(
    (set) => ({
      haptics: true,
      saveSound: true,
      swipe: true,
      liveActivity: false,
      guestShare: {},
      set: (patch) => set(patch),
    }),
    {
      name: "prefs",
      storage: createJSONStorage(() => ({
        getItem: (k) => SecureStore.getItemAsync(k),
        setItem: (k, v) => SecureStore.setItemAsync(k, v),
        removeItem: (k) => SecureStore.deleteItemAsync(k),
      })),
      partialize: ({ set: _set, ...rest }) => rest,
    },
  ),
);
