import * as SecureStore from "expo-secure-store";
import { create } from "zustand";

const TOKEN_KEY = "session-token";

/**
 * The session token lives in the Keychain, readable after the first unlock
 * so background work (widgets, intents, notification actions) can use it.
 * Later the App Group keychain access group lets extensions share it.
 */
const keychain: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

type SessionState = {
  /** null = signed out; undefined = not read from the Keychain yet. */
  token: string | null | undefined;
  hydrate: () => Promise<void>;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
};

export const useSession = create<SessionState>((set) => ({
  token: undefined,
  hydrate: async () => {
    const token = await SecureStore.getItemAsync(TOKEN_KEY, keychain).catch(
      () => null,
    );
    set({ token });
  },
  signIn: async (token) => {
    await SecureStore.setItemAsync(TOKEN_KEY, token, keychain);
    set({ token });
  },
  signOut: async () => {
    await SecureStore.deleteItemAsync(TOKEN_KEY, keychain).catch(() => {});
    set({ token: null });
  },
}));

/** For code outside React (the API client). */
export const currentToken = () => useSession.getState().token ?? null;
