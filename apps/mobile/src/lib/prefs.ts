import type { SharePrefs } from "$/lib/utils/share";
import * as SecureStore from "expo-secure-store";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/**
 * Device-only preferences (the web keeps its equivalents in
 * `USER_CONFIG.GESTURES`). Small, so the Keychain-backed SecureStore is fine.
 */
export type Prefs = {
  haptics: boolean;
  /** A chime after adding income or an expense. Off until turned on in
   * Settings → Sounds. */
  saveSound: boolean;
  swipe: boolean;
  /** Keep today's spending on the Lock Screen / Dynamic Island. */
  liveActivity: boolean;
  /** Share choices without an account (with one they're in user_config). */
  guestShare: Partial<SharePrefs>;
  /** The avatar without an account (with one it's `USER_CONFIG.AVATAR`):
   * an emoji and/or a photo kept on this phone (its file name in
   * `Documents/avatar`, see `lib/avatar.ts`). */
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
      guestShare: {},
      guestAvatar: {},
      set: (patch) => set(patch),
    }),
    {
      name: "prefs",
      // v1: the chime became opt-in, so phones that kept the old "on"
      // default start quiet too.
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
