import { AGENT_ACCESS } from "$/lib/utils/agents";

import type { AgentOverview } from "@/hooks/use-agent-session";

const when = (iso: string | Date | null) =>
  iso ? new Date(iso).toLocaleString() : null;

export function GrantDetails({ agent }: { agent: AgentOverview["agent"] }) {
  return (
    <div className="mt-3 space-y-2 text-sm">
      <p className="text-muted-foreground">
        {AGENT_ACCESS[agent.access].hint}.{" "}
        {agent.expiresAt
          ? `Access ends ${when(agent.expiresAt)}.`
          : "Access has no end date."}{" "}
        {agent.grantedAt && `Allowed ${when(agent.grantedAt)}. `}
        {agent.lastUsedAt && `Last used ${when(agent.lastUsedAt)}.`}
      </p>
      <details>
        <summary className="cursor-pointer">
          Recent activity ({agent.activity.length})
        </summary>
        <ul className="mt-2 space-y-1 text-muted-foreground">
          {agent.activity.map((a) => (
            <li key={`${a.createdAt}-${a.path}-${a.method}`}>
              {when(a.createdAt)}: {a.method} {a.path} ({a.status}, {a.action})
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
