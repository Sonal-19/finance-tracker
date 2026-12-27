import type { Server } from "@api";
import { treaty } from "@elysiajs/eden";

import { useAgentStore } from "@/stores/agent-store";

// Without cookies: the page may be open in the browser where the user is signed in.
export const agentApi = treaty<Server>(window.location.origin, {
  fetch: { credentials: "omit" },
  headers: () => {
    const { token } = useAgentStore.getState();
    return token ? { authorization: `Bearer ${token}` } : {};
  },
  parseDate: false,
}).api;
