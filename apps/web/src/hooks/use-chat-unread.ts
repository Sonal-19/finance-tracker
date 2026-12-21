import { useQuery } from "@tanstack/react-query";

import { api, call } from "@/lib/api";

/** Same key as `unreadKey` in lib/chat/chat-api.ts, so the chat module
 * refreshes it without this file importing anything from there. */
const UNREAD = ["chat", "unread"] as const;

/**
 * Unread chats for the floating button. A tiny poll (visible tabs only,
 * once a minute and on focus) that also tells the server the user is
 * around (the chat socket does that on chat screens), which is what drives "online" / "last seen" for others.
 */
export function useChatUnread(enabled: boolean) {
  return useQuery({
    queryKey: UNREAD,
    // Off on the chat screens: their socket keeps the user online there,
    // and every chat event would otherwise refetch it.
    enabled,
    queryFn: () => call(api.chat.unread.get()),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
  });
}
