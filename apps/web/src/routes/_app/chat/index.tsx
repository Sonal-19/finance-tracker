import { createFileRoute } from "@tanstack/react-router";

import { ChatList } from "@/components/chat/chat-list";

export const Route = createFileRoute("/_app/chat/")({
  component: ChatList,
});
