import type { SharePrefs } from "$/lib/utils/share";
import * as SecureStore from "expo-secure-store";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type Prefs = {
  haptics: boolean;
  saveSound: boolean;
  swipe: boolean;
  liveActivity: boolean;
  hideAmounts: boolean;
  guestShare: Partial<SharePrefs>;
  guestAvatar: {
    kind?: "photo" | "emoji" | "initials";
    emoji?: string;
    photo?: string;
    bg?: string;
  };
  set: (patch: Partial<Omit<Prefs, "set">>) => void;
};

export const usePrefs = create<Prefs>()(
  persist(
    (set) => ({
      haptics: true,
      saveSound: false,
      swipe: true,
      liveActivity: false,
      hideAmounts: false,
      guestShare: {},
      guestAvatar: {},
      set: (patch) => set(patch),
    }),
    {
      name: "prefs",
      version: 1,
      migrate: (state, version) =>
        version < 1
          ? { ...(state as Prefs), saveSound: false }
          : (state as Prefs),
      storage: createJSONStorage(() => ({
        getItem: (k) => SecureStore.getItemAsync(k),
        setItem: (k, v) => SecureStore.setItemAsync(k, v),
        removeItem: (k) => SecureStore.deleteItemAsync(k),
      })),
      partialize: ({ set: _set, ...rest }) => rest,
    },
  ),
);
