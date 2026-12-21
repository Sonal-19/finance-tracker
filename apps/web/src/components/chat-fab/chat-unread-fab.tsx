import { MessageCircle } from "lucide-react";

import { FloatBubble } from "./float-bubble";

/** Unread chats as a bubble: opens the chat when they're all in one, else
 * the list. */
export default function ChatUnreadFab({
  total,
  rooms,
  chatKey,
  onDismiss,
}: {
  total: number;
  rooms: number;
  chatKey: string | null;
  onDismiss: () => void;
}) {
  const label = `${total} unread ${total === 1 ? "message" : "messages"}`;
  return (
    <FloatBubble
      icon={<MessageCircle className="size-6" />}
      count={total}
      label={`${label}, open ${rooms === 1 && chatKey ? "chat" : "chats"}`}
      link={
        rooms === 1 && chatKey
          ? { to: "/chat/$key", params: { key: chatKey } }
          : { to: "/chat" }
      }
      onDismiss={onDismiss}
    />
  );
}
