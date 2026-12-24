import type { useChatRoom } from "@/lib/chat";

export type RoomData = NonNullable<ReturnType<typeof useChatRoom>["data"]>;
