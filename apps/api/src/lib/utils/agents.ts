import type { AgentAccess, AgentKind } from "$/db/schema/enums";

export const AGENT_LABEL: Record<AgentKind, string> = {
  claude: "Claude",
  chatgpt: "ChatGPT agent",
  muse: "Meta Muse",
  nixi: "Nixi",
  custom: "Another agent",
};

export const AGENT_KIND_OPTIONS = (Object.keys(AGENT_LABEL) as AgentKind[]).map(
  (value) => ({ value, label: AGENT_LABEL[value] }),
);

export const DEFAULT_AGENT_ACCESS: AgentAccess = "read";

export const AGENT_ACCESS: Record<
  AgentAccess,
  { label: string; hint: string }
> = {
  read: { label: "Look only", hint: "Sees your money, changes nothing" },
  add: {
    label: "Look and add",
    hint: "Adds new entries, can't edit or delete",
  },
  edit: {
    label: "Look, add and edit",
    hint: "Adds and changes entries, can't delete anything",
  },
  ask: {
    label: "Ask before deleting",
    hint: "Adds and edits. Every delete waits for your yes",
  },
  full: {
    label: "Full access",
    hint: "Adds, edits and deletes without asking",
  },
};

export const AGENT_ACCESS_OPTIONS = (
  Object.keys(AGENT_ACCESS) as AgentAccess[]
).map((value) => ({ value, ...AGENT_ACCESS[value] }));

export const agentInviteText = (site: string, code: string) =>
  `Use my SpentOwl account to record and look up my money. Read ${site}/api/agent for how it works, or open ${site}/agent in a browser. Your one-time code is ${code}`;
