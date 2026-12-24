import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { focusManager, QueryClient } from "@tanstack/react-query";
import * as Application from "expo-application";
import { AppState, Platform } from "react-native";

import { kv } from "./kv";

const DAY = 24 * 60 * 60_000;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, gcTime: 7 * DAY },
  },
});

export const persister = createAsyncStoragePersister({
  storage: kv,
  key: "query-cache",
  throttleTime: 1000,
});

export const persistOptions = {
  persister,
  maxAge: 7 * DAY,
  buster: `${Application.nativeApplicationVersion}-${Application.nativeBuildVersion}`,
};

export async function forgetCache() {
  queryClient.clear();
  await persister.removeClient();
}

AppState.addEventListener("change", (s) => {
  if (Platform.OS !== "web") focusManager.setFocused(s === "active");
});
