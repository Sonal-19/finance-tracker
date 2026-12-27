import type { AgentAccess, SelectAgent } from "$/db/schema";

// Everything not listed is closed to agents: sign-in, profile, admin, chat, share links, agents.
const OPEN =
  /^\/api\/(transactions|transfers|accounts|categories|books|budgets|goals|events|recurring|reminders|reports|fx|people|split-groups|splits|settlements|attachments)(\/|$)/;

const CREATES =
  /^\/api\/([a-z-]+|goals\/:id\/contributions|transactions\/import)\/?$/;

// Answers without changing anything.
const PREVIEWS = /\/preview\/?$/;

export type AgentAction = "read" | "add" | "change" | "delete";

export function agentAction(method: string, route: string): AgentAction | null {
  if (!OPEN.test(route)) return null;
  if (method === "GET" || (method === "POST" && PREVIEWS.test(route)))
    return "read";
  if (method === "DELETE") return "delete";
  return method === "POST" && CREATES.test(route) ? "add" : "change";
}

const MAY: Record<AgentAccess, readonly AgentAction[]> = {
  read: ["read"],
  add: ["read", "add"],
  edit: ["read", "add", "change"],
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

const IDLE_MS = 90 * 86_400_000;

export type AgentStatus = "pending" | "approved" | "denied" | "ended";

export function statusOf(
  a: Pick<
    SelectAgent,
    "state" | "expiresAt" | "lastUsedAt" | "decidedAt" | "createdAt"
  >,
): AgentStatus {
  if (a.state === "denied") return "denied";
  if (a.state === "pending")
    return a.expiresAt && a.expiresAt > new Date() ? "pending" : "ended";
  if (a.state !== "approved") return "ended";
  if (a.expiresAt && a.expiresAt <= new Date()) return "ended";
  const seen = a.lastUsedAt ?? a.decidedAt ?? a.createdAt;
  return Date.now() - seen.getTime() < IDLE_MS ? "approved" : "ended";
}
