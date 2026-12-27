import { AGENT_ACCESS } from "$/lib/utils/agents";
import { useState } from "react";

import { SectionCard } from "@/components/app/section-card";
import { ErrorState, PageLoader } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import {
  type AgentOverview,
  useAgentDeleteTxn,
  useAgentOverview,
} from "@/hooks/use-agent-session";
import { formatAmount } from "@/lib/format";
import { onError, savedToast } from "@/lib/mutation-feedback";
import { setAgentToken, useAgentStore } from "@/stores/agent-store";

import { AddCategory, AddTransaction } from "./agent-add-forms";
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
      </SectionCard>
      {access !== "read" && (
        <>
          <AddTransaction data={data} />
          <AddCategory />
        </>
      )}
      <Latest
        rows={data.recent}
        mayDelete={access === "ask" || access === "full"}
      />
      <AddUp today={data.today} />
      <ApiAccess />
    </div>
  );
}

function Latest({
  rows,
  mayDelete,
}: {
  rows: AgentOverview["recent"];
  mayDelete: boolean;
}) {
  const { remove, asking } = useAgentDeleteTxn();
  return (
    <SectionCard title="Latest transactions">
      {asking !== null && (
        <p role="status" className="mb-3 rounded-xl bg-accent p-3 text-sm">
          The user was asked to allow the delete of transaction {asking}. Keep
          this page open: it is deleted as soon as they say yes.
        </p>
      )}
      <div className="relative overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-muted-foreground">
            <tr>
              {["Id", "Date", "Category", "Note", "Added by"].map((h) => (
                <th key={h} className="py-1 pr-3 font-medium">
                  {h}
                </th>
              ))}
              <th className="py-1 text-right font-medium">Amount</th>
              {mayDelete && (
                <th>
                  <span className="sr-only">Delete</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((t) => (
              <tr key={t.id}>
                <td className="py-2 pr-3">{t.id}</td>
                <td className="py-2 pr-3 whitespace-nowrap">{t.date}</td>
                <td className="py-2 pr-3">{t.category}</td>
                <td className="py-2 pr-3">{t.note}</td>
                <td className="py-2 pr-3">{t.addedBy ?? "User"}</td>
                <td className="tabular py-2 text-right whitespace-nowrap">
                  {t.type === "credit" ? "+" : "−"}
                  {formatAmount(t.amount)}
                </td>
                {mayDelete && (
                  <td className="py-2 pl-3 text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={`Delete transaction ${t.id}`}
                      disabled={remove.isPending}
                      onClick={() =>
                        remove.mutate(t.id, {
                          onSuccess: () => savedToast("Transaction deleted"),
                          onError,
                        })
                      }
                    >
                      Delete
                    </Button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </SectionCard>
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
