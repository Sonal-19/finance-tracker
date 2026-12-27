import type { AgentAccess } from "$/db/schema/enums";
import { AGENT_ACCESS_OPTIONS, DEFAULT_AGENT_ACCESS } from "$/lib/utils/agents";
import { Bot, Trash2 } from "lucide-react";

import { SectionCard } from "@/components/app/section-card";
import { useAppForm } from "@/components/forms/app-form";
import { Button } from "@/components/ui/button";
import {
  type AgentApproval,
  type AgentRequest,
  useAnswerAgent,
  useAnswerDelete,
} from "@/hooks/use-agents";

export function RequestCard({ r }: { r: AgentRequest }) {
  const answer = useAnswerAgent();
  const form = useAppForm({
    defaultValues: { access: DEFAULT_AGENT_ACCESS as AgentAccess },
    onSubmit: ({ value }) =>
      answer
        .mutateAsync({ id: r.id, access: value.access })
        .then(() => {})
        .catch(() => {}),
  });
  return (
    <SectionCard
      className="border-primary"
      title={
        <span className="flex items-center gap-2">
          <Bot className="size-5 text-primary" /> {r.name} wants to use your
          SpentOwl
        </span>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          form.handleSubmit();
        }}
      >
        {r.purpose && <p className="text-sm">“{r.purpose}”</p>}
        <p className="text-sm text-muted-foreground">
          Check that your agent shows the code{" "}
          <strong className="font-mono text-base tracking-widest text-foreground">
            {r.matchCode}
          </strong>
          . Anyone can type a name here, so refuse it if you didn't ask an agent
          to connect.
        </p>
        <form.AppField name="access">
          {(f) => (
            <f.OptionCardsField
              legend="What it may do"
              options={AGENT_ACCESS_OPTIONS}
            />
          )}
        </form.AppField>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            disabled={answer.isPending}
            onClick={() => answer.mutate({ id: r.id, access: null })}
          >
            Refuse
          </Button>
          <form.AppForm>
            <form.SubmitButton className="flex-1">Allow</form.SubmitButton>
          </form.AppForm>
        </div>
      </form>
    </SectionCard>
  );
}

export function DeleteCard({ a }: { a: AgentApproval }) {
  const answer = useAnswerDelete();
  return (
    <SectionCard
      className="border-destructive/50"
      title={
        <span className="flex items-center gap-2">
          <Trash2 className="size-5 text-destructive" /> {a.agent.name} wants to
          delete something
        </span>
      }
    >
      <p className="mb-4 text-sm first-letter:uppercase">{a.summary}</p>
      <div className="flex gap-2">
        <Button
          variant="outline"
          className="flex-1"
          disabled={answer.isPending}
          onClick={() => answer.mutate({ id: a.id, answer: "deny" })}
        >
          Keep it
        </Button>
        <Button
          variant="destructive"
          className="flex-1"
          disabled={answer.isPending}
          onClick={() => answer.mutate({ id: a.id, answer: "allow" })}
        >
          Allow delete
        </Button>
      </div>
    </SectionCard>
  );
}
