import { AGENT_ACCESS } from "$/lib/utils/agents";
import { useState } from "react";

import { SectionCard } from "@/components/app/section-card";
import { ErrorState, PageLoader } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { useAgentOverview } from "@/hooks/use-agent-session";
import { formatAmount } from "@/lib/format";
import { setAgentToken, useAgentStore } from "@/stores/agent-store";

import { AddCategory, AddTransaction } from "./agent-add-forms";
import { TransactionBrowser } from "./agent-browser";
import { GrantDetails } from "./agent-grant";
import { AddUp } from "./agent-totals";

export function AgentWorkspace() {
  const { data, error } = useAgentOverview();
  if (error) return <ErrorState error={error} />;
  if (!data) return <PageLoader />;
  const { access } = data.agent;
  return (
    <div className="space-y-5">
      <SectionCard title={`Connected as ${data.agent.name}`}>
        <p className="text-sm">
          You work for {data.user.name} (@{data.user.username}). Your access is{" "}
          <strong>{AGENT_ACCESS[access].label}</strong>. What you add is marked
          with your name.
        </p>
        <GrantDetails agent={data.agent} />
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          {(
            [
              ["Income this month", data.thisMonth.income],
              ["Expenses this month", data.thisMonth.expense],
              ["Left this month", data.thisMonth.net],
              ["Total balance", data.balance],
            ] as const
          ).map(([label, value]) => (
            <div key={label}>
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="tabular font-semibold">{formatAmount(value)}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-sm text-muted-foreground">
          {data.totalsMean.thisMonth}
        </p>
      </SectionCard>
      {access !== "read" && (
        <>
          <AddTransaction data={data} />
          <AddCategory />
        </>
      )}
      <TransactionBrowser
        data={data}
        mayAdd={access !== "read"}
        mayEdit={access !== "read" && access !== "add"}
        mayDelete={access === "ask" || access === "full"}
      />
      <AddUp today={data.today} />
      <ApiAccess />
    </div>
  );
}

function ApiAccess() {
  const token = useAgentStore((s) => s.token);
  const [shown, setShown] = useState(false);
  return (
    <SectionCard title="Do everything else with the API">
      <div className="space-y-3 text-sm">
        <p>
          Budgets, goals, transfers, bills with friends, reports and more:{" "}
          <a href="/api/agent" className="text-primary underline">
            read the guide
          </a>
          . Send this token as an Authorization: Bearer header, and show it to
          nobody.
        </p>
        {shown && (
          <code className="block rounded-xl bg-muted p-3 break-all">
            {token}
          </code>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShown((s) => !s)}
          >
            {shown ? "Hide token" : "Show token"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setAgentToken(null)}
          >
            Forget this token
          </Button>
        </div>
      </div>
    </SectionCard>
  );
}
