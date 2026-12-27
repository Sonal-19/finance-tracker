import type { AgentAccess } from "$/db/schema/enums";
import { agentInviteText } from "$/lib/utils/agents";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert } from "react-native";

import { api, call } from "./api";
import { haptic } from "./haptics";
import { LINK_BASE } from "./links";
import { inboxKey } from "./notifications";

const KEY = ["agents"];

const fetchAgents = () => call(api.agents.get());
type Agents = Awaited<ReturnType<typeof fetchAgents>>;
export type AgentRow = Agents["agents"][number];
export type AgentApproval = Agents["approvals"][number];

export const useAgents = () =>
  useQuery({ queryKey: KEY, queryFn: fetchAgents, refetchInterval: 10_000 });

function useAgentChange<V, R>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => haptic("success"),
    onError: (e) => {
      haptic("error");
      Alert.alert("That didn't work", e.message);
    },
    onSettled: () =>
      Promise.all(
        [KEY, inboxKey].map((queryKey) => qc.invalidateQueries({ queryKey })),
      ),
  });
}

export const useInviteAgent = () =>
  useAgentChange((body: Parameters<typeof api.agents.invites.post>[0]) =>
    call(api.agents.invites.post(body)),
  );

export const useAnswerAgent = () =>
  useAgentChange((v: { id: number; access: AgentAccess | null }) =>
    v.access
      ? call(api.agents({ id: v.id }).approve.post({ access: v.access }))
      : call(api.agents({ id: v.id }).deny.post()),
  );

export const useAnswerDelete = () =>
  useAgentChange((v: { id: number; answer: "allow" | "deny" }) =>
    call(api.agents.approvals({ id: v.id }).post({ answer: v.answer })),
  );

export const useSetAgentAccess = () =>
  useAgentChange((v: { id: number; access: AgentAccess }) =>
    call(api.agents({ id: v.id }).patch({ access: v.access })),
  );

export const useEndAgent = () =>
  useAgentChange((id: number) => call(api.agents({ id }).delete()));

export const inviteText = (code: string) => agentInviteText(LINK_BASE, code);
