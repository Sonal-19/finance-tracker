import Storage from "expo-sqlite/kv-store";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { useBooks } from "./manage";

/**
 * Home's book switcher (the web's `stores/book-store.ts`): one book, or
 * `null` for all books. Per user: `clearBookScope()` on sign-out.
 */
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
      storage: createJSONStorage(() => Storage),
      partialize: ({ bookId }) => ({ bookId }),
    },
  ),
);

export const clearBookScope = () =>
  useBookScopeStore.setState({ bookId: null });

/** Active books, default first. */
export function useActiveBooks() {
  const books = useBooks().data ?? [];
  return books.filter((b) => b.status === "active");
}

/**
 * The chosen book, or `undefined` for "All books" (also when the stored
 * book was archived, deleted or belongs to someone else).
 */
export function useBookScope() {
  const selected = useBookScopeStore((s) => s.bookId);
  const list = useActiveBooks();
  const book = list.find((b) => b.id === selected);
  return { bookId: book?.id, book, list };
}
