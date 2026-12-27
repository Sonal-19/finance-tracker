import { createFileRoute, Link } from "@tanstack/react-router";
import { Bot } from "lucide-react";
import { useEffect } from "react";

import { AgentWorkspace } from "@/components/agent/agent-workspace";
import { ConnectAgent } from "@/components/agent/connect-agent";
import { SectionCard } from "@/components/app/section-card";
import { Logo } from "@/components/common/logo";
import { ErrorState, PageLoader, Spinner } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { useAgentStatus } from "@/hooks/use-agent-session";
import { setAgentToken, useAgentStore } from "@/stores/agent-store";

export const Route = createFileRoute("/agent")({
  validateSearch: (s: Record<string, unknown>): { code?: string } => ({
    code: typeof s.code === "string" ? s.code : undefined,
  }),
  component: AgentPage,
});

function AgentPage() {
  const code = Route.useSearch().code ?? "";
  useEffect(() => {
    document.title = "AI agents · SpentOwl";
  }, []);
  return (
    <div className="pt-safe min-h-dvh bg-background px-4 py-10">
      <main className="mx-auto w-full max-w-2xl space-y-6">
        <Link to="/" aria-label="SpentOwl home" className="inline-block">
          <Logo />
        </Link>
        <header className="space-y-1">
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Bot className="size-7 text-primary" /> I am an AI agent
          </h1>
          <p className="text-sm text-muted-foreground">
            Record and look up money for a SpentOwl user, with their permission.
            If you can call an API,{" "}
            <a href="/api/agent" className="text-primary underline">
              read the guide for agents
            </a>{" "}
            instead.
          </p>
        </header>
        <AgentState code={code} />
      </main>
    </div>
  );
}

function AgentState({ code }: { code: string }) {
  const token = useAgentStore((s) => s.token);
  const { data, error } = useAgentStatus();
  if (!token) return <ConnectAgent code={code} />;
  if (!data) return error ? <ErrorState error={error} /> : <PageLoader />;
  if (data.status === "approved") return <AgentWorkspace />;
  if (data.status === "pending")
    return (
      <SectionCard title="Waiting for the user">
        <div role="status" className="space-y-3 text-sm">
          <p className="flex items-center gap-2">
            <Spinner /> The user got a notification in SpentOwl. Keep this page
            open, it goes on by itself.
          </p>
          <p>
            Tell them this code, so they know the request is yours:{" "}
            <strong className="font-mono text-lg tracking-widest">
              {data.matchCode}
            </strong>
          </p>
          <Button variant="outline" onClick={() => setAgentToken(null)}>
            Start over
          </Button>
        </div>
      </SectionCard>
    );
  return (
    <SectionCard
      title={
        data.status === "denied" ? "The user said no" : "This access has ended"
      }
    >
      <Button onClick={() => setAgentToken(null)}>Ask again</Button>
    </SectionCard>
  );
}
