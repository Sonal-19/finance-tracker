import type { AgentAccess } from "$/db/schema/enums";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, call, callMsg } from "@/lib/api";
import { onError } from "@/lib/mutation-feedback";
import { invalidate, qk } from "@/lib/query-keys";

export const useAgents = () =>
  useQuery({
    queryKey: qk.agents.all,
    queryFn: () => call(api.agents.get()),
    refetchInterval: 10_000,
  });
type Agents = NonNullable<ReturnType<typeof useAgents>["data"]>;
export type AgentRequest = Agents["requests"][number];
export type AgentApproval = Agents["approvals"][number];

export function useInviteAgent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Parameters<typeof api.agents.invites.post>[0]) =>
      call(api.agents.invites.post(body)),
    onSuccess: () => invalidate(qc, [qk.agents.all]),
    onError,
  });
}

function useAgentAction<V>(fn: (v: V) => Promise<{ message: string }>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: ({ message }) => toast.success(message),
    onError,
    onSettled: () => invalidate(qc, [qk.agents.all, qk.reminders.inbox]),
  });
}

export const useAnswerAgent = () =>
  useAgentAction(
    ({ id, access }: { id: number; access: AgentAccess | null }) =>
      access
        ? callMsg(api.agents({ id }).approve.post({ access }))
        : callMsg(api.agents({ id }).deny.post()),
  );

export const useAnswerDelete = () =>
  useAgentAction(({ id, answer }: { id: number; answer: "allow" | "deny" }) =>
    callMsg(api.agents.approvals({ id }).post({ answer })),
  );

export const useSetAgentAccess = () =>
  useAgentAction(({ id, access }: { id: number; access: AgentAccess }) =>
    callMsg(api.agents({ id }).patch({ access })),
  );

export const useEndAgent = () =>
  useAgentAction((id: number) => callMsg(api.agents({ id }).delete()));
