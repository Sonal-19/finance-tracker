import type { useChatRoom } from "@/lib/chat";

/** A chat room as `useChatRoom` loads it. */
export type RoomData = NonNullable<ReturnType<typeof useChatRoom>["data"]>;
