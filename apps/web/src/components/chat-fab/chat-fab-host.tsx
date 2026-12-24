import { lazy, Suspense, useEffect, useState } from "react";

import { useChatUnread } from "@/hooks/use-chat-unread";

const ChatUnreadFab = lazy(() => import("./chat-unread-fab"));

export function ChatFabHost({ pathname }: { pathname: string }) {
  const onChat = pathname.startsWith("/chat");
  const { data } = useChatUnread(!onChat);
  const [dismissed, setDismissed] = useState<{
    total: number;
    key: string | null;
  } | null>(null);

  const total = data?.total ?? 0;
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
