import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { create } from "zustand";

import { useLatest } from "./use-latest";

/**
 * "Create it from here": a picker (category, payment method, book, person)
 * offers "New …", opens that thing's form sheet with `?pick=<token>`, and
 * when the form saves a new row it hands the id back here. The picker that
 * asked selects it, so nobody has to leave a half-filled form, create the
 * thing elsewhere and start over.
 *
 * Tokens are per picker instance; a result nobody claims is ignored.
 */
type Created = { token: string; id: number };

const usePicked = create<{ last: Created | null }>(() => ({ last: null }));

export type PickKind = "category" | "account" | "book" | "person";

const ROUTES = {
  category: "/categories/edit",
  account: "/accounts/edit",
  book: "/books/edit",
  person: "/person/new",
} as const;

let seq = 0;
const newToken = (kind: PickKind) => `${kind}:${Date.now()}:${++seq}`;

/** Called by a form after it created a row (no-op without a token). */
export function handBack(token: string | undefined, id: unknown) {
  if (!token || typeof id !== "number" || !id) return;
  usePicked.setState({ last: { token, id } });
}

/** The id of what `mutate` returned, from the API's row or `localWrite`. */
export const idOf = (row: unknown) =>
  row && typeof row === "object" && "id" in row
    ? (row as { id: unknown }).id
    : undefined;

/**
 * For a picker: `create(params)` opens the form for a new one; `onCreated`
 * runs with its id once it's saved.
 */
export function useCreateAndPick(
  kind: PickKind,
  onCreated: (id: number) => void,
) {
  const token = useRef<string | null>(null);
  const cb = useLatest(onCreated);
  useEffect(
    () =>
      usePicked.subscribe((s) => {
        if (s.last && s.last.token === token.current) {
          token.current = null;
          cb.current(s.last.id);
        }
      }),
    [cb],
  );
  return (params: Record<string, string> = {}) => {
    token.current = newToken(kind);
    router.push({
      pathname: ROUTES[kind],
      params: { ...params, pick: token.current },
    });
  };
}
