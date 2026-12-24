import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { clear, createStore, del, get, set } from "idb-keyval";
import type { PersistStorage, StorageValue } from "zustand/middleware";

const store = createStore("finance-tracker", "kv");

export function idbStorage<S>(): PersistStorage<S> {
  return {
    getItem: async (name) =>
      ((await get(name, store)) as StorageValue<S> | undefined) ?? null,
    setItem: (name, value) => set(name, value, store),
    removeItem: (name) => del(name, store),
  };
}

export const queryPersister = createAsyncStoragePersister({
  key: "query-cache",
  storage: {
    getItem: (key) => get(key, store),
    setItem: (key, value) => set(key, value, store),
    removeItem: (key) => del(key, store),
  },
  serialize: (data) => data as never,
  deserialize: (data) => data as never,
  throttleTime: 1000,
});

export const CHAT_OUTBOX_KEY = "chat-outbox";

export const forgetKey = (name: string) => del(name, store);

export const clearOfflineStore = () => clear(store);
