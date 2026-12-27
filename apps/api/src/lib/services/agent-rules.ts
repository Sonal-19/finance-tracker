import type { AgentAccess } from "$/db/schema";

// Everything not listed is closed to agents: sign-in, profile, admin, chat, share links, agents.
const OPEN =
  /^\/api\/(transactions|transfers|accounts|categories|books|budgets|goals|events|recurring|reminders|reports|fx|people|split-groups|splits|settlements|attachments)(\/|$)/;

const CREATES = /^\/api\/([a-z-]+|goals\/:id\/contributions)\/?$/;

export type AgentAction = "read" | "add" | "change" | "delete";

export function agentAction(method: string, route: string): AgentAction | null {
  if (!OPEN.test(route)) return null;
  if (method === "GET") return "read";
  if (method === "DELETE") return "delete";
  return method === "POST" && CREATES.test(route) ? "add" : "change";
}

const MAY: Record<AgentAccess, readonly AgentAction[]> = {
  read: ["read"],
  add: ["read", "add"],
  ask: ["read", "add", "change", "delete"],
  full: ["read", "add", "change", "delete"],
};

export const mayAgent = (access: AgentAccess, action: AgentAction) =>
  MAY[access].includes(action);

// Creates that a retry could repeat: the agent must send a clientId so the retry is safe.
const NEEDS_CLIENT_ID =
  /^\/api\/(transactions|transfers|splits|settlements)\/?$/;

export const agentNeedsClientId = (method: string, route: string) =>
  method === "POST" && NEEDS_CLIENT_ID.test(route);
