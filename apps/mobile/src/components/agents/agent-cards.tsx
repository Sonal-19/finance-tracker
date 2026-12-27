import type { AgentAccess } from "$/db/schema/enums";
import {
  AGENT_ACCESS,
  AGENT_ACCESS_OPTIONS,
  DEFAULT_AGENT_ACCESS,
} from "$/lib/utils/agents";
import { type ReactNode, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { NativeButton } from "@/components/native/button";
import { type SFSymbol, SymbolView } from "@/components/symbol";
import { MenuRow } from "@/components/ui";
import {
  type AgentApproval,
  type AgentRow,
  useAnswerAgent,
  useAnswerDelete,
} from "@/lib/agents";
import { useColors } from "@/lib/theme";

function Ask(props: {
  symbol: SFSymbol;
  title: string;
  children: ReactNode;
  no: string;
  yes: string;
  destructive?: boolean;
  busy: boolean;
  onAnswer: (yes: boolean) => void;
}) {
  const c = useColors();
  return (
    <View style={[styles.card, { backgroundColor: c.card }]}>
      <View style={styles.head}>
        <SymbolView
          name={props.symbol}
          size={24}
          tintColor={props.destructive ? c.expense : c.primary}
        />
        <Text style={[styles.title, { color: c.foreground }]}>
          {props.title}
        </Text>
      </View>
      {props.children}
      <View style={styles.buttons}>
        <NativeButton
          wide
          variant="glass"
          size="regular"
          color={c.foreground}
          label={props.no}
          disabled={props.busy}
          style={styles.half}
          onPress={() => props.onAnswer(false)}
        />
        <NativeButton
          wide
          size="regular"
          destructive={props.destructive}
          label={props.yes}
          busy={props.busy}
          style={styles.half}
          onPress={() => props.onAnswer(true)}
        />
      </View>
    </View>
  );
}

export function RequestCard({ r }: { r: AgentRow }) {
  const c = useColors();
  const answer = useAnswerAgent();
  const [access, setAccess] = useState<AgentAccess>(DEFAULT_AGENT_ACCESS);
  return (
    <Ask
      symbol="sparkles"
      title={`${r.name} wants to use your SpentOwl`}
      no="Refuse"
      yes="Allow"
      busy={answer.isPending}
      onAnswer={(yes) =>
        answer.mutate({ id: r.id, access: yes ? access : null })
      }
    >
      {r.purpose ? (
        <Text style={[styles.body, { color: c.foreground }]}>
          “{r.purpose}”
        </Text>
      ) : null}
      <Text style={[styles.code, { color: c.foreground }]} selectable>
        {r.matchCode}
      </Text>
      <Text style={[styles.body, { color: c.muted }]}>
        Check that your agent shows this code. Anyone can type a name, so refuse
        it if you didn't ask an agent to connect.
      </Text>
      <View style={[styles.menu, { backgroundColor: c.background }]}>
        <MenuRow
          label="Access"
          value={access}
          options={AGENT_ACCESS_OPTIONS}
          onChange={(v) => setAccess(v as AgentAccess)}
        />
      </View>
      <Text style={[styles.body, { color: c.muted }]}>
        {AGENT_ACCESS[access].hint}.
      </Text>
    </Ask>
  );
}

export function DeleteCard({ a }: { a: AgentApproval }) {
  const c = useColors();
  const answer = useAnswerDelete();
  return (
    <Ask
      symbol="trash.fill"
      title={`${a.agent.name} wants to delete something`}
      no="Keep it"
      yes="Allow delete"
      destructive
      busy={answer.isPending}
      onAnswer={(yes) =>
        answer.mutate({ id: a.id, answer: yes ? "allow" : "deny" })
      }
    >
      <Text style={[styles.body, { color: c.foreground }]}>
        {a.summary.charAt(0).toUpperCase() + a.summary.slice(1)}
      </Text>
    </Ask>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, padding: 16, gap: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { flex: 1, fontSize: 18, fontWeight: "700" },
  body: { fontSize: 14, lineHeight: 20 },
  code: {
    fontSize: 30,
    fontWeight: "700",
    letterSpacing: 8,
    textAlign: "center",
  },
  menu: { borderRadius: 12, overflow: "hidden" },
  buttons: { flexDirection: "row", gap: 10 },
  half: { flex: 1 },
});
