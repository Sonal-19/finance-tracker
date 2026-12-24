import { useQuery } from "@tanstack/react-query";

import { api, call } from "@/lib/api";

const UNREAD = ["chat", "unread"] as const;

export function useChatUnread(enabled: boolean) {
  return useQuery({
    queryKey: UNREAD,
    enabled,
    queryFn: () => call(api.chat.unread.get()),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
  });
}
