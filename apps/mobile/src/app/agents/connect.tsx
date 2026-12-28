import type { AgentAccess, AgentKind } from "$/db/schema/enums";
import {
  AGENT_ACCESS,
  AGENT_ACCESS_OPTIONS,
  AGENT_KIND_OPTIONS,
  DEFAULT_AGENT_ACCESS,
} from "$/lib/utils/agents";
import { useState } from "react";

import { AgentPrompt } from "@/components/agents/agent-prompt";
import { Footnote, TextRow } from "@/components/form-rows";
import { NativeButton } from "@/components/native/button";
import { SheetHeader } from "@/components/sheet-header";
import { SheetScrollView } from "@/components/sheet-scroll";
import { Card, MenuRow, ui } from "@/components/ui";
import { useInviteAgent } from "@/lib/agents";
import { copyLink } from "@/lib/links";
import { useSaveGuard } from "@/lib/save-guard";
import { useColors } from "@/lib/theme";

export default function ConnectAgentSheet() {
  const c = useColors();
  const invite = useInviteAgent();
  const [kind, setKind] = useState<AgentKind>("claude");
  const [name, setName] = useState("");
  const [access, setAccess] = useState<AgentAccess>(DEFAULT_AGENT_ACCESS);
  const guard = useSaveGuard();
  const custom = kind === "custom";
  const missing =
    custom && !name.trim() ? guard.need("name", "Give the agent a name") : null;
  const code = invite.data?.code;

  return (
    <SheetScrollView
      style={{ backgroundColor: c.background }}
      contentContainerStyle={ui.sheet}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      contentInsetAdjustmentBehavior="automatic"
    >
      <SheetHeader
        title={code ? "Prompt for your agent" : "Connect an agent"}
      />
      {code ? (
        <>
          <Footnote>
            Paste this prompt into your agent. The code in it works once, for 24
            hours, and is shown only now. Whoever has it gets the access you
            picked, so give it to nobody else.
          </Footnote>
          <AgentPrompt entry={{ code }} />
          <NativeButton
            wide
            variant="plain"
            size="regular"
            label="Copy only the code"
            onPress={() => copyLink(code)}
          />
        </>
      ) : (
        <>
          <Card>
            <MenuRow
              label="Agent"
              value={kind}
              options={AGENT_KIND_OPTIONS}
              onChange={(v) => setKind(v as AgentKind)}
            />
            {custom ? (
              <TextRow
                ref={guard.ref("name")}
                label="Its name"
                value={name}
                onChangeText={setName}
                placeholder="Shown on what it adds"
                maxLength={40}
                invalid={!!guard.error("name", missing)}
              />
            ) : null}
            <MenuRow
              label="Access"
              value={access}
              options={AGENT_ACCESS_OPTIONS}
              onChange={(v) => setAccess(v as AgentAccess)}
            />
          </Card>
          <Footnote>{AGENT_ACCESS[access].hint}.</Footnote>
          <NativeButton
            wide
            label="Make a code"
            busy={invite.isPending}
            onPress={() => {
              if (guard.ok(missing))
                invite.mutate({
                  kind,
                  access,
                  name: custom ? name.trim() : undefined,
                });
            }}
          />
        </>
      )}
    </SheetScrollView>
  );
}
