import { type ChatRoomItem, useChatLive } from "@/lib/chat";

/** "14:05" today, "Mon" this week, else "4 Dec". */
export function when(at: unknown) {
  const d = new Date(String(at));
  const now = new Date();
  if (d.toDateString() === now.toDateString())
    return d.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  if (now.getTime() - d.getTime() < 6 * 86_400_000)
    return d.toLocaleDateString("en-IN", { weekday: "short" });
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** A room's second line in the list: who's typing, else the last message. */
export function useRoomPreview(room: ChatRoomItem) {
  const typers = useChatLive((s) => s.typing[room.key]);
  const typing = Object.keys(typers ?? {}).length > 0;
  const last = room.last;
  const preview = typing
    ? "typing…"
    : last
      ? `${last.mine ? "You: " : room.kind === "group" && last.senderName ? `${last.senderName.split(" ")[0]}: ` : ""}${last.text}`
      : "No messages yet";
  return { typing, preview };
}
