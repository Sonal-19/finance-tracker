import type { AgentAccess, AgentKind } from "$/db/schema/enums";
import { DEFAULT_AGENT_ACCESS } from "$/lib/utils/agents";
import { z } from "zod";

export const zAgentUsername = z
  .string()
  .trim()
  .min(1, "Enter the user's username");
export const zAgentCode = z.string().trim().min(8, "Enter the whole code");

export const agentNameProblem = (kind: AgentKind, name: string) =>
  kind === "custom" && !name.trim() ? "Give the agent a name" : undefined;

export const newInvite: {
  kind: AgentKind;
  name: string;
  access: AgentAccess;
} = { kind: "claude", name: "", access: DEFAULT_AGENT_ACCESS };

export const toAgent = <T extends { kind: AgentKind; name: string }>(v: T) => ({
  ...v,
  name: v.kind === "custom" ? v.name.trim() : undefined,
});
