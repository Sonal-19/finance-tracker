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

export type AgentEntry = { code: string } | { username: string };

export function agentPrompt(site: string, entry: AgentEntry) {
  const access =
    "code" in entry
      ? `Get access with my one-time code ${entry.code}: POST ${site}/api/agent/redeem with {"code":"${entry.code}"}.`
      : `Ask me for access: POST ${site}/api/agent/requests with {"username":"${entry.username}","kind":"..."}. The guide lists the kinds, pick yours. Show me the matchCode, then wait until I allow you in SpentOwl.`;
  return `Connect to my SpentOwl, where I track my money, so you can record and look up entries for me.

1. Read the guide first: ${site}/api/agent. If you can only use a browser, open ${site}/agent instead and follow the page.
2. ${access} Keep the token you get secret and use it on every call.
3. Call GET ${site}/api/agent/overview, then tell me in short what you see and what you can do.

Ask me when an amount, date or category is unclear. Never make up an entry.`;
}
