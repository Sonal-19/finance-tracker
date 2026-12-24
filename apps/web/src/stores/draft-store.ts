import { useCallback } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";

import { idbStorage } from "@/lib/offline/idb";

export type Draft<T = unknown> = {
  value: T;
  files: File[];
  base?: string;
  at: number;
};

interface DraftState {
  drafts: Record<string, Draft>;
  ownerId: number | null;
  put: (key: string, draft: Partial<Draft> & { value: unknown }) => void;
  clear: (key: string) => void;
}

const MAX_AGE = 7 * 24 * 60 * 60_000;

export const useDraftStore = create<DraftState>()(
  persist(
    (set) => ({
      drafts: {},
      ownerId: null,
      put: (key, draft) =>
        set((s) => ({
          drafts: {
            ...s.drafts,
            [key]: { files: [], ...s.drafts[key], ...draft, at: Date.now() },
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
      storage: idbStorage(),
      partialize: (s) =>
        ({ drafts: s.drafts, ownerId: s.ownerId }) as DraftState,
      merge: (persisted, current) => {
        const saved = persisted as Partial<DraftState> | undefined;
        const drafts = saved?.drafts ?? {};
        const fresh = Object.fromEntries(
          Object.entries(drafts).filter(([, d]) => Date.now() - d.at < MAX_AGE),
        );
        return { ...current, drafts: fresh, ownerId: saved?.ownerId ?? null };
      },
    },
  ),
);

export const getDraft = <T>(key: string) =>
  useDraftStore.getState().drafts[key] as Draft<T> | undefined;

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
  const setFiles = useCallback(
    (files: File[]) =>
      put(key, { value: getDraft<T>(key)?.value ?? fallback, files }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, put],
  );
  return {
    value,
    setValue,
    files: draft?.files ?? [],
    setFiles,
    draft,
  };
}
