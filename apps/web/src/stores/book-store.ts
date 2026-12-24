import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface BookState {
  bookId: number | null;
  setBookId: (id: number | null) => void;
}

export const useBookStore = create<BookState>()(
  persist(
    (set) => ({
      bookId: null,
      setBookId: (bookId) => set({ bookId }),
    }),
    { name: "ft-book", storage: createJSONStorage(() => localStorage) },
  ),
);
