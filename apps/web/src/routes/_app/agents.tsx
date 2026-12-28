import type { AgentAccess } from "$/db/schema/enums";
import { AGENT_ACCESS_OPTIONS } from "$/lib/utils/agents";
import { createFileRoute } from "@tanstack/react-router";
import { formatDistanceToNow } from "date-fns";
import { Bot, Plus } from "lucide-react";
import { useState } from "react";

import { AgentPrompt } from "@/components/agents/agent-prompt";
import { DeleteCard, RequestCard } from "@/components/agents/agent-requests";
import { InviteAgentSheet } from "@/components/agents/invite-agent-sheet";
import { SectionCard } from "@/components/app/section-card";
import { confirm } from "@/components/common/confirm-dialog";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, ErrorState, PageLoader } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import {
  type AgentRequest,
  useAgents,
  useEndAgent,
  useSetAgentAccess,
} from "@/hooks/use-agents";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/_app/agents")({
  component: AgentsPage,
});

const ago = (d: string | Date) =>
  formatDistanceToNow(new Date(d), { addSuffix: true });

function AgentsPage() {
  const { data, error } = useAgents();
  const { user } = useAuth();
  const [inviting, setInviting] = useState(false);
  return (
    <div className="max-w-2xl space-y-5">
      <PageHeader
        title="Agents"
        description="AI agents that may record and look up your money. What they add carries their name."
        actions={
          <Button onClick={() => setInviting(true)}>
            <Plus /> Connect an agent
          </Button>
        }
      />
      {data?.requests.map((r) => (
        <RequestCard key={r.id} r={r} />
      ))}
      {data?.approvals.map((a) => (
        <DeleteCard key={a.id} a={a} />
      ))}
      {data ? (
        <Connected agents={data.agents} />
      ) : error ? (
        <ErrorState error={error} />
      ) : (
        <PageLoader />
      )}
      {!!data?.invites.length && <Invites invites={data.invites} />}
      {user && (
        <SectionCard title="Prompt for your agent">
          <p className="mb-3 text-sm text-muted-foreground">
            Paste it into any AI agent. It asks for access and you allow it
            here. To let it in without asking, connect it with a code.
          </p>
          <AgentPrompt entry={{ username: user.username }} />
        </SectionCard>
      )}
      <InviteAgentSheet open={inviting} onOpenChange={setInviting} />
    </div>
  );
}

function Connected({ agents }: { agents: AgentRequest[] }) {
  const setAccess = useSetAgentAccess();
  const end = useEndAgent();
  if (!agents.length)
    return (
      <EmptyState icon={<Bot className="size-8" />} title="No agents yet">
        Paste the prompt below into your agent, or connect one with a code.
      </EmptyState>
    );
  const onEnd = async (a: AgentRequest) => {
    const yes = await confirm({
      title: `End access for ${a.name}?`,
      description: "It stops working at once. What it added stays.",
      confirmText: "End access",
      destructive: true,
    });
    if (yes) end.mutate(a.id);
  };
  return (
    <SectionCard title="Connected">
      <ul className="divide-y">
        {agents.map((a) => (
          <li
            key={a.id}
            className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
              <Bot className="size-4.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{a.name}</p>
              <p className="text-xs text-muted-foreground">
                {a.lastUsedAt ? `Used ${ago(a.lastUsedAt)}` : "Not used yet"}
              </p>
            </div>
            <select
              aria-label={`Access of ${a.name}`}
              className="order-last h-11 w-full rounded-md border border-input bg-transparent px-3 text-sm sm:order-none sm:w-auto md:h-9"
              value={a.access ?? undefined}
              disabled={setAccess.isPending}
              onChange={(e) =>
                setAccess.mutate({
                  id: a.id,
                  access: e.target.value as AgentAccess,
                })
              }
            >
              {AGENT_ACCESS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <Button
              variant="outline"
              className="text-destructive"
              disabled={end.isPending}
              onClick={() => onEnd(a)}
            >
              End
            </Button>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

function Invites({ invites }: { invites: AgentRequest[] }) {
  const end = useEndAgent();
  return (
    <SectionCard title="Codes not used yet">
      <ul className="divide-y">
        {invites.map((i) => (
          <li
            key={i.id}
            className="flex items-center justify-between gap-3 py-2 text-sm"
          >
            <span>
              {i.name}
              <span className="text-muted-foreground">
                {" "}
                · made {ago(i.createdAt)}
              </span>
            </span>
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive"
              disabled={end.isPending}
              onClick={() => end.mutate(i.id)}
            >
              Cancel
            </Button>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
