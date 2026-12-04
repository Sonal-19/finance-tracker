import { Link } from "expo-router";
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AccountNeeded } from "@/components/account-needed";
import { Avatar, Empty, EntityIcon } from "@/components/ui";
import {
  type ChatRoomItem,
  markRead,
  useChatLive,
  useChatRooms,
} from "@/lib/chat";
import { haptic } from "@/lib/haptics";
import { useIsGuest } from "@/lib/session";
import { useColors } from "@/lib/theme";

/** "14:05" today, "Mon" this week, else "4 Dec". */
function when(at: unknown) {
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

function Row({ room }: { room: ChatRoomItem }) {
  const c = useColors();
  const typers = useChatLive((s) => s.typing[room.key]);
  const typing = Object.values(typers ?? {});
  const last = room.last;
  const preview = typing.length
    ? "typing…"
    : last
      ? `${last.mine ? "You: " : room.kind === "group" && last.senderName ? `${last.senderName.split(" ")[0]}: ` : ""}${last.text}`
      : "No messages yet";
  return (
    <Link href={`/chat/${room.key}`} asChild>
      <Link.Trigger>
        {/* Layout on an inner view: Link passes props through and
            can't carry a style function. */}
        <Pressable onPressIn={() => haptic("select")}>
          {({ pressed }) => (
            <View
              style={[styles.row, pressed && { backgroundColor: c.border }]}
            >
              <View>
                {room.kind === "group" ? (
                  <EntityIcon
                    icon={room.icon ?? "users"}
                    color={room.color ?? c.primary}
                    size={48}
                  />
                ) : (
                  <Avatar name={room.title} linked size={48} />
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
                      color: typing.length ? c.primary : c.muted,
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
            onPress={() => {
              markRead(room.key, last.id);
              haptic("success");
            }}
          />
        </Link.Menu>
      ) : null}
    </Link>
  );
}

/** Chats with people you split with (tagged on SpentOwl) and your groups. */
function ChatsScreenSigned() {
  const c = useColors();
  const q = useChatRooms();
  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.flex, { backgroundColor: c.background }]}
    >
      <FlatList
        data={q.data ?? []}
        keyExtractor={(r) => r.key}
        renderItem={({ item }) => <Row room={item} />}
        ItemSeparatorComponent={() => (
          <View style={[styles.sep, { backgroundColor: c.border }]} />
        )}
        ListHeaderComponent={
          <Text style={[styles.h1, { color: c.foreground }]}>Chats</Text>
        }
        ListEmptyComponent={
          <Empty>
            {q.isPending
              ? "Loading…"
              : (q.error?.message ??
                "Chats open with people you've tagged by @username and with your groups. Add someone in Split & share.")}
          </Empty>
        }
        refreshControl={
          <RefreshControl
            refreshing={q.isRefetching}
            onRefresh={() => void q.refetch()}
          />
        }
        contentContainerStyle={{ paddingBottom: 140 }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  h1: { fontSize: 34, fontWeight: "700", padding: 16 },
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
  sep: { height: StyleSheet.hairlineWidth, marginLeft: 76 },
});

/** Account-free mode can't share with anyone: explain and offer sign-up. */
export default function ChatsScreen() {
  if (useIsGuest())
    return (
      <AccountNeeded
        symbol="bubble.left.and.bubble.right.fill"
        title="Chats"
        body="Talk about bills and payments with the people you split with. Chats need a free account."
        points={[
          "Every bill and payment shows up as a card",
          "Replies, read receipts and typing",
          "Your balance with each person at the top",
        ]}
      />
    );
  return <ChatsScreenSigned />;
}
