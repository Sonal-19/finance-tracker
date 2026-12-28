import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { agentApi } from "@/lib/agent-api";
import { call } from "@/lib/api";
import { invalidate, qk } from "@/lib/query-keys";
import { useAgentStore } from "@/stores/agent-store";

export const FILE_ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export type FileOwner = { transactionId: number } | { splitId: number };

export const useAgentFiles = (owner: FileOwner) =>
  useQuery({
    queryKey: qk.agent.files(owner),
    queryFn: () => call(agentApi.attachments.get({ query: owner })),
  });

export function useAgentUpload(owner: FileOwner) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      if (file.size > MAX_FILE_BYTES)
        throw new Error("Files can be up to 10 MB");
      return call(agentApi.attachments.post({ ...owner, file }));
    },
    onSuccess: () => invalidate(qc, [qk.agent.all]),
  });
}

// The file route needs the bearer token, so a plain link cannot open it.
export async function openAgentFile(f: { id: number }) {
  const init = {
    credentials: "omit" as const,
    headers: { authorization: `Bearer ${useAgentStore.getState().token}` },
  };
  const res = await fetch(`/api/attachments/${f.id}/file`, init).catch(
    () => null,
  );
  if (!res?.ok) throw new Error("Couldn't open that file");
  const url = URL.createObjectURL(await res.blob());
  window.open(url, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
