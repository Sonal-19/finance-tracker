import { AGENT_ACCESS_OPTIONS, AGENT_KIND_OPTIONS } from "$/lib/utils/agents";

import { agentNameProblem, newInvite, toAgent } from "@/_definitions/agent.z";
import { AgentPrompt, copyForAgent } from "@/components/agents/agent-prompt";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { useAppForm } from "@/components/forms/app-form";
import { Button } from "@/components/ui/button";
import { useInviteAgent } from "@/hooks/use-agents";
import { useSheetSession } from "@/hooks/use-sheet-session";

export function InviteAgentSheet(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { session } = useSheetSession(props.open);
  return (
    <ResponsiveSheet
      {...props}
      title="Connect an agent"
      description="Make a code and get a prompt to paste into your agent. The code works once, for 24 hours."
    >
      <InviteForm key={session} />
    </ResponsiveSheet>
  );
}

function InviteForm() {
  const invite = useInviteAgent();
  const form = useAppForm({
    defaultValues: newInvite,
    onSubmit: ({ value }) =>
      invite
        .mutateAsync(toAgent(value))
        .then(() => {})
        .catch(() => {}),
  });
  if (invite.data) return <CodeReady code={invite.data.code} />;
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <form.AppField name="kind">
        {(f) => (
          <f.ChoiceGridField legend="Agent" options={AGENT_KIND_OPTIONS} />
        )}
      </form.AppField>
      <form.Subscribe selector={(s) => s.values.kind}>
        {(kind) =>
          kind === "custom" && (
            <form.AppField
              name="name"
              validators={{
                onSubmit: ({ value }) => agentNameProblem(kind, value),
              }}
            >
              {(f) => (
                <f.TextField
                  label="Its name"
                  maxLength={40}
                  hint="Shown on everything it adds."
                />
              )}
            </form.AppField>
          )
        }
      </form.Subscribe>
      <form.AppField name="access">
        {(f) => (
          <f.OptionCardsField
            legend="What it may do"
            options={AGENT_ACCESS_OPTIONS}
          />
        )}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton size="lg" className="w-full" pending="Making it…">
          Make a code
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );
}

function CodeReady({ code }: { code: string }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Paste this prompt into your agent. The code in it is shown only now, and
        whoever has it gets the access you picked, so give it to nobody else.
      </p>
      <AgentPrompt entry={{ code }} />
      <Button
        size="lg"
        variant="outline"
        className="w-full"
        onClick={() => copyForAgent(code)}
      >
        Copy only the code
      </Button>
    </div>
  );
}
