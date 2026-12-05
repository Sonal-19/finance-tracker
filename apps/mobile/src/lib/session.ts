import * as SecureStore from "expo-secure-store";
import Storage from "expo-sqlite/kv-store";
import { create } from "zustand";
import { useThemeStore } from "./theme";

const TOKEN_KEY = "session-token";
const GUEST_KEY = "guest-mode";

/**
 * The session token lives in the Keychain, readable after the first unlock
 * so background work (widgets, intents, notification actions) can use it.
 * Later the App Group keychain access group lets extensions share it.
 *
 * Without a token the app can still be used fully on the device ("guest",
 * see `lib/local.ts`); only the features that need other people or the
 * server (split & share, chat, sync, receipt scanning) ask for an account.
 */
const keychain: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

type SessionState = {
  /** null = signed out; undefined = not read from the Keychain yet. */
  token: string | null | undefined;
  /** Using the app without an account, on this device only. */
  guest: boolean;
  hydrate: () => Promise<void>;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
  startGuest: () => void;
  /** Back to the welcome screen (the on-device data stays). */
  leaveGuest: () => void;
};

export const useSession = create<SessionState>((set) => ({
  token: undefined,
  guest: false,
  hydrate: async () => {
    const token = await SecureStore.getItemAsync(TOKEN_KEY, keychain).catch(
      () => null,
    );
    // Async on purpose: at launch the persisted stores are still opening
    // the kv-store, and a sync read here opens it a second time and starts
    // a transaction inside theirs (crashes on Android).
    const guest = !token && (await Storage.getItemAsync(GUEST_KEY)) === "1";
    set({ token, guest });
  },
  signIn: async (token) => {
    await SecureStore.setItemAsync(TOKEN_KEY, token, keychain);
    Storage.removeItemSync(GUEST_KEY);
    set({ token, guest: false });
  },
  signOut: async () => {
    await SecureStore.deleteItemAsync(TOKEN_KEY, keychain).catch(() => {});
    // Their colours are theirs: the next person starts on the defaults.
    useThemeStore.getState().reset();
    set({ token: null });
  },
  startGuest: () => {
    Storage.setItemSync(GUEST_KEY, "1");
    set({ guest: true });
  },
  leaveGuest: () => {
    Storage.removeItemSync(GUEST_KEY);
    set({ guest: false });
  },
}));

/** For code outside React (the API client). */
export const currentToken = () => useSession.getState().token ?? null;

/** No account: answer from the device (`lib/local.ts`), never the API. */
export const isGuest = () => {
  const s = useSession.getState();
  return !s.token && s.guest;
};

export const useIsGuest = () => useSession((s) => !s.token && s.guest);
