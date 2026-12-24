import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type AppUser = {
  id: number;
  name: string;
  email: string;
  username: string;
  taggedExpenses: "manual" | "auto";
  role: "user" | "admin";
  monthlyBudget: number | null;
  upiId: string | null;
  hasPassword?: boolean;
};

interface AuthState {
  user: AppUser | null;
  setUser: (user: AppUser | null) => void;
  clearUser: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      setUser: (user) => set({ user }),
      clearUser: () => set({ user: null }),
    }),
    { name: "ft-user", storage: createJSONStorage(() => localStorage) },
  ),
);
