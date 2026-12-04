import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { focusManager, QueryClient } from "@tanstack/react-query";
import * as Application from "expo-application";
import Storage from "expo-sqlite/kv-store";
import { AppState, Platform } from "react-native";

const DAY = 24 * 60 * 60_000;

/**
 * Same idea as the web's IndexedDB cache: every answer is kept in SQLite, so
 * the app opens with the last data at once (and offline) and refreshes
 * behind it. Busted per build, so a new app version never reads answers of
 * an older API shape.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, gcTime: 7 * DAY },
  },
});

export const persister = createAsyncStoragePersister({
  storage: Storage,
  key: "query-cache",
  throttleTime: 1000,
});

export const persistOptions = {
  persister,
  maxAge: 7 * DAY,
  buster: `${Application.nativeApplicationVersion}-${Application.nativeBuildVersion}`,
};

/** Signing out (or another user) leaves nothing of the previous user. */
export async function forgetCache() {
  queryClient.clear();
  await persister.removeClient();
}

// Refetch stale screens when the app comes back to the foreground.
AppState.addEventListener("change", (s) => {
  if (Platform.OS !== "web") focusManager.setFocused(s === "active");
});
