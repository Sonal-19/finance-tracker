import * as SecureStore from "expo-secure-store";
import { create } from "zustand";

import { kv } from "./kv";
import { useThemeStore } from "./theme";

const TOKEN_KEY = "session-token";
const GUEST_KEY = "guest-mode";

const keychain: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

type SessionState = {
  token: string | null | undefined;
  guest: boolean;
  hydrate: () => Promise<void>;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
  startGuest: () => void;
  leaveGuest: () => void;
};

export const useSession = create<SessionState>((set) => ({
  token: undefined,
  guest: false,
  hydrate: async () => {
    const token = await SecureStore.getItemAsync(TOKEN_KEY, keychain).catch(
      () => null,
    );
    const guest = !token && (await kv.getItem(GUEST_KEY)) === "1";
    set({ token, guest });
  },
  signIn: async (token) => {
    await SecureStore.setItemAsync(TOKEN_KEY, token, keychain);
    kv.removeItemSync(GUEST_KEY);
    set({ token, guest: false });
  },
  signOut: async () => {
    await SecureStore.deleteItemAsync(TOKEN_KEY, keychain).catch(() => {});
    useThemeStore.getState().reset();
    set({ token: null });
  },
  startGuest: () => {
    kv.setItemSync(GUEST_KEY, "1");
    set({ guest: true });
  },
  leaveGuest: () => {
    kv.removeItemSync(GUEST_KEY);
    set({ guest: false });
  },
}));

export const currentToken = () => useSession.getState().token ?? null;

export const isGuest = () => {
  const s = useSession.getState();
  return !s.token && s.guest;
};

export const useIsGuest = () => useSession((s) => !s.token && s.guest);
