import {
  AGENT_ACCESS_OPTIONS,
  AGENT_KIND_OPTIONS,
  agentInviteText,
} from "$/lib/utils/agents";
import { Copy } from "lucide-react";
import { toast } from "sonner";

import { agentNameProblem, newInvite, toAgent } from "@/_definitions/agent.z";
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
      description="Make a code and give it to your agent. It works once, for 24 hours."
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
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied");
    } catch {
      toast.error("Couldn't copy. Select the code and copy it yourself.");
    }
  };
  return (
    <div className="space-y-4">
      <p className="rounded-xl bg-muted p-4 text-center font-mono text-lg font-semibold tracking-wider select-all">
        {code}
      </p>
      <p className="text-sm text-muted-foreground">
        It is shown only now. Whoever has it gets the access you picked, so give
        it to nobody but your agent.
      </p>
      <Button
        size="lg"
        className="w-full"
        onClick={() => copy(agentInviteText(window.location.origin, code))}
      >
        <Copy /> Copy message for the agent
      </Button>
      <Button
        size="lg"
        variant="outline"
        className="w-full"
        onClick={() => copy(code)}
      >
        Copy only the code
      </Button>
    </div>
  );
}
