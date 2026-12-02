import { lazy, Suspense } from "react";
import { useChatUnread } from "@/hooks/use-chat-unread";

// The button itself is a separate chunk, fetched only the first time there
// is something unread; the shell keeps just this host and a tiny poll.
const ChatUnreadFab = lazy(() => import("./chat-unread-fab"));

/** Floating "new messages" button, hidden on the chat screens themselves. */
export function ChatFabHost({ pathname }: { pathname: string }) {
  const onChat = pathname.startsWith("/chat");
  const { data } = useChatUnread(!onChat);
  if (!data?.total || onChat) return null;
  return (
    <Suspense fallback={null}>
      <ChatUnreadFab total={data.total} rooms={data.rooms} chatKey={data.key} />
    </Suspense>
  );
}
