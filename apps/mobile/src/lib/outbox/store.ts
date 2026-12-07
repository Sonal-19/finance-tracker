import Storage from "expo-sqlite/kv-store";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Op, State } from "./types";

/** `outbox.ts` starts a flush once the queue is read back from SQLite. */
let afterHydrate = () => {};
export const onHydrated = (fn: () => void) => {
  afterHydrate = fn;
  if (useOutbox.getState().hydrated) fn();
};

export const useOutbox = create<State>()(
  persist(
    (): State => ({
      ops: [],
      idMap: {},
      online: true,
      syncing: false,
      hydrated: false,
    }),
    {
      name: "outbox",
      storage: createJSONStorage(() => Storage),
      partialize: ({ ops, idMap }) => ({ ops, idMap }) as State,
      onRehydrateStorage: () => () => {
        useOutbox.setState({ hydrated: true });
        afterHydrate();
      },
    },
  ),
);

export const get = () => useOutbox.getState();
export const setOps = (fn: (ops: Op[]) => Op[]) =>
  useOutbox.setState((s) => ({ ops: fn(s.ops) }));

/** Negative ids mark rows that only exist on this device so far. */
export const newTempId = () => -(Math.floor(Math.random() * 2 ** 30) + 1);

export const realId = (id: number) => (id > 0 ? id : (get().idMap[id] ?? null));

export const targetOf = (op: Op) =>
  "tempId" in op ? op.tempId : "id" in op ? op.id : null;
