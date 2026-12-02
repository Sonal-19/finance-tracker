import { Link } from "@tanstack/react-router";
import { MessageCircle } from "lucide-react";

/** "3 new messages": opens the chat when they're all in one, else the list.
 * Sits above the phone tab bar, bottom-right on desktop. */
export default function ChatUnreadFab({
  total,
  rooms,
  chatKey,
}: {
  total: number;
  rooms: number;
  chatKey: string | null;
}) {
  const label = `${total > 99 ? "99+" : total} new ${total === 1 ? "message" : "messages"}`;
  const cls =
    "chat-pop fixed right-4 bottom-[calc(6.25rem+env(safe-area-inset-bottom))] z-40 inline-flex items-center gap-2 rounded-full bg-primary py-2.5 pr-4 pl-3 text-sm font-medium text-primary-foreground shadow-lg shadow-primary/30 ring-4 ring-background transition-transform active:scale-95 md:right-6 md:bottom-6";
  const body = (
    <>
      <span className="relative">
        <MessageCircle className="size-5" />
        <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-primary-foreground" />
        <span className="absolute -top-0.5 -right-0.5 size-2 animate-ping rounded-full bg-primary-foreground motion-reduce:hidden" />
      </span>
      {label}
    </>
  );
  return rooms === 1 && chatKey ? (
    <Link
      to="/chat/$key"
      params={{ key: chatKey }}
      className={cls}
      aria-label={`${label}, open chat`}
    >
      {body}
    </Link>
  ) : (
    <Link to="/chat" className={cls} aria-label={`${label}, open chats`}>
      {body}
    </Link>
  );
}
