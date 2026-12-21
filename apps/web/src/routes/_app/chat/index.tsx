import { createFileRoute } from "@tanstack/react-router";

import { ChatList } from "@/components/chat/chat-list";

// Code-split by the router plugin: the chat module (list, room, socket,
// outbox) only downloads when a chat screen is opened.
export const Route = createFileRoute("/_app/chat/")({
  component: ChatList,
});
