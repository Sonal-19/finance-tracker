import Storage from "expo-sqlite/kv-store";
import { useCallback } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/**
 * Half-filled forms, kept until they're saved or "Start over" is tapped (the
 * phone's twin of the web's `stores/draft-store.ts`). Swiping a sheet away,
 * the app being killed or the phone restarting loses nothing: reopening the
 * form carries on where it was left. Per user: `clearDrafts()` on sign-out.
 */
export type Draft<T = unknown> = {
  value: T;
  /** For an edit: the row's `updatedAt` the draft started from. A draft for
   * an older version of the row is dropped instead of restored. */
  base?: string;
  at: number;
};

type DraftState = {
  drafts: Record<string, Draft>;
  put: (key: string, draft: Partial<Draft> & { value: unknown }) => void;
  clear: (key: string) => void;
};

/** Drafts older than this are dropped (a week). */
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
      // Synchronous storage: the draft is there on the sheet's first render.
      storage: createJSONStorage(() => Storage),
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

/** Sign-out: the next person starts with no one else's half-typed forms.
 * `onDrop` gets each draft's value (to delete photos it kept). */
export function clearDrafts(onDrop?: (value: unknown) => void) {
  const { drafts } = useDraftStore.getState();
  if (onDrop) for (const d of Object.values(drafts)) onDrop(d.value);
  useDraftStore.setState({ drafts: {} });
}

/**
 * A form's state, living in the draft store under `key` (like `useState`,
 * but it outlives the screen and the app). `fallback` shows until a draft
 * exists.
 */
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
    // `fallback` is only a placeholder; the stored draft is the truth.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, put],
  );
  return { value, setValue, draft };
}
