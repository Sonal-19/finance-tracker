import type { AgentKind } from "$/db/schema/enums";
import { AGENT_KIND_OPTIONS } from "$/lib/utils/agents";

import {
  agentNameProblem,
  toAgent,
  zAgentCode,
  zAgentUsername,
} from "@/_definitions/agent.z";
import { SectionCard } from "@/components/app/section-card";
import { useAppForm } from "@/components/forms/app-form";
import { useAskAccess, useRedeemCode } from "@/hooks/use-agent-session";
import { onError } from "@/lib/mutation-feedback";

export function ConnectAgent({ code }: { code: string }) {
  return (
    <div className="space-y-5">
      <RedeemForm initial={code} />
      <AskForm />
    </div>
  );
}

function Problem({ error }: { error: Error | null }) {
  return error ? (
    <p role="alert" className="text-sm text-destructive">
      {error.message}
    </p>
  ) : null;
}

function RedeemForm({ initial }: { initial: string }) {
  const redeem = useRedeemCode();
  const form = useAppForm({
    defaultValues: { code: initial },
    onSubmit: ({ value }) => redeem.mutateAsync(value.code).catch(onError),
  });
  return (
    <SectionCard title="I have a code from the user">
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          form.handleSubmit();
        }}
      >
        <form.AppField name="code" validators={{ onSubmit: zAgentCode }}>
          {(f) => (
            <f.TextField
              label="One-time code"
              placeholder="OWL-XXXX-XXXX-XXXX"
              autoComplete="off"
              autoCapitalize="characters"
            />
          )}
        </form.AppField>
        <Problem error={redeem.error} />
        <form.AppForm>
          <form.SubmitButton className="w-full" pending="Checking…">
            Connect with this code
          </form.SubmitButton>
        </form.AppForm>
      </form>
    </SectionCard>
  );
}

function AskForm() {
  const ask = useAskAccess();
  const form = useAppForm({
    defaultValues: {
      username: "",
      kind: "claude" as AgentKind,
      name: "",
      purpose: "",
    },
    onSubmit: ({ value }) =>
      ask
        .mutateAsync({
          ...toAgent(value),
          purpose: value.purpose.trim() || undefined,
        })
        .catch(onError),
  });
  return (
    <SectionCard title="I have no code: ask the user">
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          form.handleSubmit();
        }}
      >
        <form.AppField
          name="username"
          validators={{ onSubmit: zAgentUsername }}
        >
          {(f) => (
            <f.TextField
              label="SpentOwl username of the user you work for"
              autoComplete="off"
              autoCapitalize="none"
              hint="They get a notification and allow or refuse you."
            />
          )}
        </form.AppField>
        <form.AppField name="kind">
          {(f) => (
            <f.SelectField
              label="Which agent are you"
              options={AGENT_KIND_OPTIONS}
            />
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
                {(f) => <f.TextField label="Your name" maxLength={40} />}
              </form.AppField>
            )
          }
        </form.Subscribe>
        <form.AppField name="purpose">
          {(f) => (
            <f.TextField
              label="What you want to do (optional)"
              maxLength={200}
              placeholder="Record your expenses"
            />
          )}
        </form.AppField>
        <Problem error={ask.error} />
        <form.AppForm>
          <form.SubmitButton className="w-full" pending="Asking…">
            Request access
          </form.SubmitButton>
        </form.AppForm>
      </form>
    </SectionCard>
  );
}
