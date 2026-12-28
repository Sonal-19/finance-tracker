import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";

import { agentApi } from "@/lib/agent-api";
import { ApiError, call } from "@/lib/api";
import { invalidate, qk } from "@/lib/query-keys";
import { setAgentToken, useAgentStore } from "@/stores/agent-store";

const WAIT = 20;

const isRefused = (e: unknown) => e instanceof ApiError && e.status === 401;

export function useAgentStatus() {
  const token = useAgentStore((s) => s.token);
  return useQuery({
    queryKey: qk.agent.status(token),
    queryFn: ({ client, queryKey }) =>
      call(
        agentApi.agent.status.get({
          query: { wait: client.getQueryData(queryKey) ? WAIT : 0 },
        }),
      ).catch((e) => {
        if (isRefused(e)) setAgentToken(null);
        throw e;
      }),
    enabled: !!token,
    refetchInterval: (q) =>
      q.state.data?.status === "pending" || q.state.error ? 1000 : false,
  });
}

export function useAskAccess() {
  return useMutation({
    mutationFn: (body: Parameters<typeof agentApi.agent.requests.post>[0]) =>
      call(agentApi.agent.requests.post(body)),
    onSuccess: (r) => setAgentToken(r.token),
  });
}

export function useRedeemCode() {
  return useMutation({
    mutationFn: (code: string) => call(agentApi.agent.redeem.post({ code })),
    onSuccess: (r) => setAgentToken(r.token),
  });
}

export const useAgentOverview = () =>
  useQuery({
    queryKey: qk.agent.overview,
    queryFn: () => call(agentApi.agent.overview.get()),
  });
export type AgentOverview = NonNullable<
  ReturnType<typeof useAgentOverview>["data"]
>;

export const useAgentTotals = (range: { from: string; to: string } | null) =>
  useQuery({
    queryKey: qk.agent.totals(range),
    queryFn: () =>
      call(
        agentApi.reports.summary.get({
          query: { period: "custom", ...range! },
        }),
      ),
    enabled: !!range,
  });

export type AgentTxnFilters = {
  q?: string;
  from?: string;
  to?: string;
  categoryIds?: string;
  accountId?: number;
  sort?: "newest" | "oldest" | "largest" | "smallest";
  limit: number;
  offset: number;
};

export const useAgentTxns = (filters: AgentTxnFilters) =>
  useQuery({
    queryKey: qk.agent.txns(filters),
    queryFn: () => call(agentApi.transactions.get({ query: filters })),
    placeholderData: keepPreviousData,
  });
export type AgentTxn = NonNullable<
  ReturnType<typeof useAgentTxns>["data"]
>["items"][number];

function useAgentWrite<V, R>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => invalidate(qc, [qk.agent.all]),
  });
}

export const useAgentAddTxn = () =>
  useAgentWrite((body: Parameters<typeof agentApi.transactions.post>[0]) =>
    call(agentApi.transactions.post(body)),
  );

export const useAgentUpdateTxn = () =>
  useAgentWrite(
    ({
      id,
      ...body
    }: { id: number } & Parameters<
      ReturnType<typeof agentApi.transactions>["patch"]
    >[0]) => call(agentApi.transactions({ id }).patch(body)),
  );

export const useAgentAddCategory = () =>
  useAgentWrite((body: { name: string; type: "credit" | "debit" }) =>
    call(
      agentApi.categories.post({ ...body, icon: "circle", color: "#64748b" }),
    ),
  );

async function waitForYes(id: number) {
  for (;;) {
    try {
      const { status } = await call(
        agentApi.agent.approvals({ id }).get({ query: { wait: WAIT } }),
      );
      if (status !== "pending") return status === "approved";
    } catch (e) {
      if (!(e instanceof ApiError && e.isNetwork)) throw e;
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

// With "ask" access a delete answers 403 and waits for the user's yes; then it is sent again.
async function deleteAsking(
  send: () => Promise<unknown>,
  onAsk: (asking: boolean) => void,
) {
  try {
    await send();
  } catch (e) {
    const wait =
      e instanceof ApiError
        ? (e.data as { approvalId?: number; status?: string } | null)
        : null;
    if (!wait?.approvalId || wait.status === "denied") throw e;
    onAsk(true);
    const yes = await waitForYes(wait.approvalId).finally(() => onAsk(false));
    if (!yes) throw new ApiError("The user said no. Nothing was deleted.", 403);
    await send();
  }
}

export function useAgentDeleteTxn() {
  const [asking, setAsking] = useState<number | null>(null);
  const remove = useAgentWrite((id: number) =>
    deleteAsking(
      () => call(agentApi.transactions({ id }).delete()),
      (on) => setAsking(on ? id : null),
    ),
  );
  return { remove, asking };
}

export function useAgentDeleteFile() {
  const [asking, setAsking] = useState(false);
  const remove = useAgentWrite((id: number) =>
    deleteAsking(() => call(agentApi.attachments({ id }).delete()), setAsking),
  );
  return { remove, asking };
}
