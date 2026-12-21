import { lazy, Suspense, useEffect, useState } from "react";

import { useChatUnread } from "@/hooks/use-chat-unread";

// The bubble is a separate chunk, fetched only the first time there is
// something unread; the shell keeps just this host and a tiny poll.
const ChatUnreadFab = lazy(() => import("./chat-unread-fab"));

/**
 * The floating bubble slot (`FloatBubble`), hidden on the chat screens.
 * Today it shows unread chats; the AI agent will take the same spot when
 * nothing is unread, so anything else wanting a floating button goes here.
 *
 * Dismissing hides it until something new arrives (the count goes up or
 * the newest chat changes); it's per tab and forgotten on reload.
 */
export function ChatFabHost({ pathname }: { pathname: string }) {
  const onChat = pathname.startsWith("/chat");
  const { data } = useChatUnread(!onChat);
  const [dismissed, setDismissed] = useState<{
    total: number;
    key: string | null;
  } | null>(null);

  const total = data?.total ?? 0;
  // Once everything is read, the next message brings it back.
  useEffect(() => {
    if (data && !total) setDismissed(null);
  }, [data, total]);
  const hidden =
    !!dismissed && total <= dismissed.total && data?.key === dismissed.key;
  if (!total || onChat || hidden) return null;
  return (
    <Suspense fallback={null}>
      <ChatUnreadFab
        total={total}
        rooms={data!.rooms}
        chatKey={data!.key}
        onDismiss={() => setDismissed({ total, key: data!.key })}
      />
    </Suspense>
  );
}
