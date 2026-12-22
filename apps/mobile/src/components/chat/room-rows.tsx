import { Pressable, StyleSheet, Text, View } from "react-native";

import { Link } from "@/components/menu-link";
import { Avatar, EntityIcon } from "@/components/ui";
import { type ChatRoomItem, markRead } from "@/lib/chat";
import { useRoomPreview, when } from "@/lib/chat-preview";
import { haptic } from "@/lib/haptics";
import { useRipple } from "@/lib/press";
import { useColors } from "@/lib/theme";

/** Rooms in Chats. iPhone: rows of our own with a peek on touch and hold;
 * Android: one native list (`room-rows.android.tsx`). */
export function RoomRows({ rooms }: { rooms: ChatRoomItem[] }) {
  return rooms.map((r) => <Row key={r.key} room={r} />);
}

function Row({ room }: { room: ChatRoomItem }) {
  const c = useColors();
  const ripple = useRipple();
  const { typing, preview } = useRoomPreview(room);
  const last = room.last;
  const read = () => {
    if (!last) return;
    markRead(room.key, last.id);
    haptic("success");
  };
  return (
    <Link href={`/chat/${room.key}`} asChild>
      <Link.Trigger>
        {/* Layout on an inner view: Link passes props through and
            can't carry a style function. A plain push, no AppleZoom: a
            zoomed screen closes on a downward drag, and a chat needs that
            drag to scroll back through its messages. */}
        <Pressable android_ripple={ripple} onPressIn={() => haptic("select")}>
          {({ pressed }) => (
            <View
              style={[
                styles.row,
                pressed && !ripple && { backgroundColor: c.border },
              ]}
            >
              <View>
                {room.kind === "group" ? (
                  <EntityIcon
                    icon={room.icon ?? "users"}
                    color={room.color ?? c.primary}
                    size={48}
                  />
                ) : (
                  <Avatar
                    name={room.title}
                    linked
                    size={48}
                    face={room.avatar}
                    userId={room.userId}
                  />
                )}
                {room.online ? (
                  <View style={[styles.dot, { borderColor: c.background }]} />
                ) : null}
              </View>
              <View style={styles.middle}>
                <View style={styles.top}>
                  <Text
                    style={[styles.title, { color: c.foreground }]}
                    numberOfLines={1}
                  >
                    {room.title}
                  </Text>
                  <Text
                    style={{
                      color: room.unread ? c.primary : c.muted,
                      fontSize: 13,
                    }}
                  >
                    {last ? when(room.lastMessageAt) : ""}
                  </Text>
                </View>
                <View style={styles.top}>
                  <Text
                    style={{
                      flex: 1,
                      color: typing ? c.primary : c.muted,
                      fontSize: 15,
                    }}
                    numberOfLines={2}
                  >
                    {preview}
                  </Text>
                  {room.unread ? (
                    <View
                      style={[styles.badge, { backgroundColor: c.primary }]}
                    >
                      <Text style={[styles.badgeText, { color: c.onPrimary }]}>
                        {room.unread > 99 ? "99+" : room.unread}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </View>
          )}
        </Pressable>
      </Link.Trigger>
      {/* Touch and hold: peek at the chat (not marked read) + actions. */}
      <Link.Preview />
      {room.unread && last ? (
        <Link.Menu>
          <Link.MenuAction
            title="Mark as read"
            icon="checkmark.message"
            onPress={read}
          />
        </Link.Menu>
      ) : null}
    </Link>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: "center",
  },
  middle: { flex: 1, gap: 2 },
  top: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { flex: 1, fontSize: 17, fontWeight: "600" },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  badgeText: { color: "#fff", fontSize: 13, fontWeight: "700" },
  dot: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: "#22c55e",
    borderWidth: 2,
  },
});
