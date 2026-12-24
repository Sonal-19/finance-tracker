import { useCallback } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { kv } from "./kv";

export type Draft<T = unknown> = {
  value: T;
  base?: string;
  at: number;
};

type DraftState = {
  drafts: Record<string, Draft>;
  put: (key: string, draft: Partial<Draft> & { value: unknown }) => void;
  clear: (key: string) => void;
};

const MAX_AGE = 7 * 24 * 60 * 60_000;

export const useDraftStore = create<DraftState>()(
  persist(
    (set) => ({
      drafts: {},
      put: (key, draft) =>
        set((s) => ({
          drafts: {
            ...s.drafts,
            [key]: { ...s.drafts[key], ...draft, at: Date.now() },
          },
        })),
      clear: (key) =>
        set((s) => {
          const { [key]: _gone, ...rest } = s.drafts;
          return { drafts: rest };
        }),
    }),
    {
      name: "drafts",
      storage: createJSONStorage(() => kv),
      partialize: (s) => ({ drafts: s.drafts }) as DraftState,
      merge: (persisted, current) => {
        const drafts = (persisted as Partial<DraftState> | undefined)?.drafts;
        const fresh = Object.fromEntries(
          Object.entries(drafts ?? {}).filter(
            ([, d]) => Date.now() - d.at < MAX_AGE,
          ),
        );
        return { ...current, drafts: fresh };
      },
    },
  ),
);

export const getDraft = <T>(key: string) =>
  useDraftStore.getState().drafts[key] as Draft<T> | undefined;

export function clearDrafts(onDrop?: (value: unknown) => void) {
  const { drafts } = useDraftStore.getState();
  if (onDrop) for (const d of Object.values(drafts)) onDrop(d.value);
  useDraftStore.setState({ drafts: {} });
}

export function useDraft<T>(key: string, fallback: T) {
  const draft = useDraftStore((s) => s.drafts[key]) as Draft<T> | undefined;
  const put = useDraftStore((s) => s.put);
  const value = draft?.value ?? fallback;
  const setValue = useCallback(
    (next: T | ((prev: T) => T)) => {
      const prev = (getDraft<T>(key)?.value ?? fallback) as T;
      put(key, {
        value: typeof next === "function" ? (next as (p: T) => T)(prev) : next,
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, put],
  );
  return { value, setValue, draft };
}
