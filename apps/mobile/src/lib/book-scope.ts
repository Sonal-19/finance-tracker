import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { kv } from "./kv";
import { useBooks } from "./manage";

type BookScopeState = {
  bookId: number | null;
  setBookId: (id: number | null) => void;
};

export const useBookScopeStore = create<BookScopeState>()(
  persist(
    (set) => ({
      bookId: null,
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
  useBookScopeStore.setState({ bookId: null });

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
