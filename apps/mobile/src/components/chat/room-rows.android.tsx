import { router } from "expo-router";
import { View } from "react-native";

import { leadSpec, NativeRow, RowCard } from "@/components/native/rows.android";
import { type ChatRoomItem, markRead } from "@/lib/chat";
import { useRoomPreview, when } from "@/lib/chat-preview";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

/** Rooms in Chats as one native list; the iPhone's are `room-rows.tsx`. */
export function RoomRows({ rooms }: { rooms: ChatRoomItem[] }) {
  return (
    <View style={{ marginHorizontal: 16 }}>
      <RowCard>
        {rooms.map((r) => (
          <Room key={r.key} room={r} />
        ))}
      </RowCard>
    </View>
  );
}

function Room({ room }: { room: ChatRoomItem }) {
  const c = useColors();
  const { typing, preview } = useRoomPreview(room);
  const last = room.last;
  const read = () => {
    if (!last) return;
    markRead(room.key, last.id);
    haptic("success");
  };
  return (
    <NativeRow
      spec={{
        title: room.title,
        bold: true,
        subtitle: preview,
        subtitleColor: typing ? c.primary : undefined,
        lead: leadSpec(
          room.kind === "group"
            ? {
                icon: room.icon ?? "users",
                color: room.color ?? c.primary,
                size: 48,
              }
            : {
                person: room.title,
                linked: true,
                size: 48,
                face: room.avatar,
                userId: room.userId,
                online: !!room.online,
              },
          c,
        ),
        value: {
          text: last ? when(room.lastMessageAt) : undefined,
          color: room.unread ? c.primary : c.muted,
          strong: false,
          count: room.unread
            ? room.unread > 99
              ? "99+"
              : String(room.unread)
            : undefined,
        },
      }}
      onPress={() => router.push(`/chat/${room.key}`)}
      menu={
        room.unread && last
          ? [
              {
                title: "Mark as read",
                icon: "checkmark.message",
                onPress: read,
              },
            ]
          : []
      }
    />
  );
}
