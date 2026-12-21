import { createFileRoute } from "@tanstack/react-router";

import { ChatRoom } from "@/components/chat/chat-room";

/** `$key` is the room as this user names it: `u<userId>` (a person) or
 * `g<groupId>` (a group), so a chat opens from cache with no lookup. */
export const Route = createFileRoute("/_app/chat/$key")({
  component: ChatRoomPage,
});

function ChatRoomPage() {
  const { key } = Route.useParams();
  // A fresh room per chat so scroll and drafts never leak between them.
  return <ChatRoom key={key} chatKey={key} />;
}
