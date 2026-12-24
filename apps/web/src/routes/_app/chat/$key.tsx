import { createFileRoute } from "@tanstack/react-router";

import { ChatRoom } from "@/components/chat/chat-room";

export const Route = createFileRoute("/_app/chat/$key")({
  component: ChatRoomPage,
});

function ChatRoomPage() {
  const { key } = Route.useParams();
  return <ChatRoom key={key} chatKey={key} />;
}
