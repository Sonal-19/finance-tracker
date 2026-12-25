import { router } from "expo-router";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { kv } from "./kv";
import { useBooks } from "./manage";

type Only = { accountId: number } | { bookId: number };

type BookScopeState = {
  bookId: number | null;
  // What "View all" asked the Transactions tab to show. Not saved.
  only: Only | null;
  setBookId: (id: number | null) => void;
};

export const useBookScopeStore = create<BookScopeState>()(
  persist(
    (set) => ({
      bookId: null,
      only: null,
      setBookId: (bookId) => set({ bookId }),
    }),
    {
      name: "book-scope",
      storage: createJSONStorage(() => kv),
      partialize: ({ bookId }) => ({ bookId }),
    },
  ),
);

export const clearBookScope = () =>
  useBookScopeStore.setState({ bookId: null, only: null });

export function viewAll(only: Only) {
  useBookScopeStore.setState({ only });
  router.dismissTo("/transactions");
}

export function useActiveBooks() {
  const books = useBooks().data ?? [];
  return books.filter((b) => b.status === "active");
}

export function useBookScope() {
  const selected = useBookScopeStore((s) => s.bookId);
  const list = useActiveBooks();
  const book = list.find((b) => b.id === selected);
  return { bookId: book?.id, book, list };
}
