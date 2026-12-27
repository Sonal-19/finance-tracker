import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export const useAgentStore = create<{ token: string | null }>()(
  persist(() => ({ token: null as string | null }), {
    name: "ft-agent",
    storage: createJSONStorage(() => localStorage),
  }),
);

export const setAgentToken = (token: string | null) =>
  useAgentStore.setState({ token });
