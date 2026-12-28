import type { AgentAccess } from "$/db/schema/enums";
import { AGENT_ACCESS, AGENT_ACCESS_OPTIONS } from "$/lib/utils/agents";
import { router, Stack } from "expo-router";
import { useEffect } from "react";
import { Alert, ScrollView } from "react-native";

import { DeleteCard, RequestCard } from "@/components/agents/agent-cards";
import { AgentPrompt } from "@/components/agents/agent-prompt";
import { EmptyAction } from "@/components/empty-action";
import { Footnote } from "@/components/form-rows";
import { pageMorph } from "@/components/morph";
import { PageTitle, usePageScroll } from "@/components/page-title";
import { PullRefresh } from "@/components/pull-refresh";
import { Empty, ListRow, RowCard, SectionLabel, ui } from "@/components/ui";
import { showActionSheet } from "@/lib/action-sheet";
import { agentsOpen } from "@/lib/agent-alert";
import {
  type AgentRow,
  useAgents,
  useEndAgent,
  useSetAgentAccess,
} from "@/lib/agents";
import { ago } from "@/lib/notice-look";
import { useMe } from "@/lib/queries";
import { useColors } from "@/lib/theme";
import { useToolbarIcon } from "@/lib/toolbar-icons";

const agoIn = (at: unknown) =>
  ago(at).replace(/^[A-Z]/, (l) => l.toLowerCase());

export default function AgentsScreen() {
  const c = useColors();
  const page = usePageScroll();
  const tb_plus = useToolbarIcon("plus");
  const q = useAgents();
  const username = useMe().data?.username;
  const setAccess = useSetAgentAccess();
  const end = useEndAgent();
  useEffect(agentsOpen, []);
  const { requests, approvals, agents, invites } = q.data ?? {
    requests: [],
    approvals: [],
    agents: [],
    invites: [],
  };

  const askEnd = (a: AgentRow) =>
    Alert.alert(
      `End access for ${a.name}?`,
      "It stops working at once. What it added stays.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "End access",
          style: "destructive",
          onPress: () => end.mutate(a.id),
        },
      ],
    );

  const change = (a: AgentRow) => {
    const levels = AGENT_ACCESS_OPTIONS.map((o) => o.label);
    showActionSheet(
      {
        title: `${a.name} may`,
        options: [...levels, "End access", "Cancel"],
        destructiveButtonIndex: levels.length,
        cancelButtonIndex: levels.length + 1,
      },
      (i) => {
        const access = AGENT_ACCESS_OPTIONS[i ?? -1]?.value;
        if (access) setAccess.mutate({ id: a.id, access });
        else if (i === levels.length) askEnd(a);
      },
    );
  };

  return (
    <>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon={tb_plus}
          accessibilityLabel="Connect an agent"
          onPress={() => router.push("/agents/connect")}
        />
      </Stack.Toolbar>
      <ScrollView
        {...page.scroll}
        style={{ backgroundColor: c.background }}
        contentContainerStyle={[ui.screen, page.padTop]}
        refreshControl={<PullRefresh onRefresh={() => void q.refetch()} />}
      >
        <PageTitle title="Agents" morph={pageMorph("agents")} />
        {requests.map((r) => (
          <RequestCard key={r.id} r={r} />
        ))}
        {approvals.map((a) => (
          <DeleteCard key={a.id} a={a} />
        ))}

        <SectionLabel>CONNECTED</SectionLabel>
        {agents.length ? (
          <RowCard>
            {agents.map((a, i) => (
              <ListRow
                key={a.id}
                first={i === 0}
                symbol="sparkles"
                title={a.name}
                subtitle={[
                  AGENT_ACCESS[a.access as AgentAccess].label,
                  a.lastUsedAt ? `used ${agoIn(a.lastUsedAt)}` : "not used yet",
                ].join(" · ")}
                href
                onPress={() => change(a)}
              />
            ))}
          </RowCard>
        ) : q.isPending ? (
          <Empty>Loading…</Empty>
        ) : q.error && !q.data ? (
          <Empty>{q.error.message}</Empty>
        ) : (
          <>
            <Empty>No agents yet.</Empty>
            <EmptyAction label="Connect an agent" href="/agents/connect" />
          </>
        )}
        <Footnote>
          AI agents that may record and look up your money. What they add
          carries their name.
        </Footnote>

        {invites.length ? (
          <>
            <SectionLabel>CODES NOT USED YET</SectionLabel>
            <RowCard>
              {invites.map((v, i) => (
                <ListRow
                  key={v.id}
                  first={i === 0}
                  symbol="link"
                  title={v.name}
                  subtitle={`Made ${agoIn(v.createdAt)}`}
                  onPress={() =>
                    Alert.alert(`Cancel the code for ${v.name}?`, undefined, [
                      { text: "Keep it", style: "cancel" },
                      {
                        text: "Cancel the code",
                        style: "destructive",
                        onPress: () => end.mutate(v.id),
                      },
                    ])
                  }
                />
              ))}
            </RowCard>
          </>
        ) : null}

        {username ? (
          <>
            <SectionLabel>PROMPT FOR YOUR AGENT</SectionLabel>
            <AgentPrompt entry={{ username }} />
            <Footnote>
              Paste it into any AI agent. It asks for access and you allow it
              here. To let it in without asking, connect it with a code.
            </Footnote>
          </>
        ) : null}
      </ScrollView>
    </>
  );
}
