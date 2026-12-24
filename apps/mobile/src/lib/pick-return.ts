import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { create } from "zustand";

import { useLatest } from "./use-latest";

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

export function handBack(token: string | undefined, id: unknown) {
  if (!token || typeof id !== "number" || !id) return;
  usePicked.setState({ last: { token, id } });
}

export const idOf = (row: unknown) =>
  row && typeof row === "object" && "id" in row
    ? (row as { id: unknown }).id
    : undefined;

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
