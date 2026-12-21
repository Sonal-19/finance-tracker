import { router, Stack } from "expo-router";
import { useDeferredValue, useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { AccountNeeded } from "@/components/account-needed";
import { AddFab } from "@/components/add-fab";
import { MeToolbar } from "@/components/avatar";
import { EmptyAction } from "@/components/empty-action";
import { Link } from "@/components/menu-link";
import { PullRefresh } from "@/components/pull-refresh";
import { SymbolView } from "@/components/symbol";
import { Avatar, Empty, EntityIcon } from "@/components/ui";
import {
  type ChatRoomItem,
  markRead,
  useChatLive,
  useChatRooms,
} from "@/lib/chat";
import { haptic } from "@/lib/haptics";
import { IOS } from "@/lib/platform";
import { pressedStyle, rippleClip, useRipple } from "@/lib/press";
import { useIsGuest } from "@/lib/session";
import { useColors } from "@/lib/theme";
import { useToolbarIcon } from "@/lib/toolbar-icons";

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
  const ripple = useRipple();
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

type Filter = "all" | "people" | "groups" | "unread";

/** A capsule filter chip; the picked one is filled with the accent tint. */
function Chip(props: {
  label: string;
  count?: number;
  on: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  const ripple = useRipple();
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: props.on }}
      android_ripple={ripple}
      style={({ pressed }) => [
        styles.chip,
        props.on
          ? { backgroundColor: c.accent, borderColor: c.accent }
          : { borderColor: c.border },
        rippleClip,
        pressedStyle(pressed),
      ]}
    >
      <Text
        style={[styles.chipText, { color: props.on ? c.accentText : c.muted }]}
      >
        {props.label}
        {props.count ? (
          <Text style={styles.chipCount}>{` ${props.count}`}</Text>
        ) : null}
      </Text>
    </Pressable>
  );
}

/** Lower-case, accents off: "Café" finds "cafe". */
const fold = (v: string) =>
  v
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Every word typed must appear in the name, @username or last message. */
function matches(room: ChatRoomItem, words: string[]) {
  if (!words.length) return true;
  const hay = fold(
    [
      room.title,
      (room as { username?: string | null }).username ?? "",
      room.last?.text ?? "",
      room.last?.senderName ?? "",
    ].join(" "),
  );
  return words.every((w) => hay.includes(w));
}

/** Chats with people you split with (tagged on SpentOwl) and your groups. */
function ChatsScreenSigned() {
  const c = useColors();
  const tb_newChat = useToolbarIcon("plus.bubble");
  const q = useChatRooms();
  const [filter, setFilter] = useState<Filter>("all");
  const [text, setText] = useState("");
  const query = useDeferredValue(text);
  const rooms = useMemo(() => q.data ?? [], [q.data]);
  const unread = rooms.filter((r) => r.unread > 0).length;
  const hasGroups = rooms.some((r) => r.kind === "group");
  const hasPeople = rooms.some((r) => r.kind !== "group");
  // "Unread" shows only while something is unread (or it's picked).
  const showUnread = unread > 0 || filter === "unread";
  // Filter chips like Messages / WhatsApp: only the ones that can match.
  const chips: { value: Filter; label: string; count?: number }[] = [
    { value: "all", label: "All" },
    ...(showUnread
      ? [{ value: "unread" as const, label: "Unread", count: unread }]
      : []),
    ...(hasGroups && hasPeople
      ? [
          { value: "people" as const, label: "People" },
          { value: "groups" as const, label: "Groups" },
        ]
      : []),
  ];
  const pickFilter = (v: Filter) => {
    haptic("select");
    setFilter(v);
  };

  const shown = useMemo(() => {
    const words = fold(query.trim()).split(/\s+/).filter(Boolean);
    return rooms.filter(
      (r) =>
        (filter === "all" ||
          (filter === "people" && r.kind !== "group") ||
          (filter === "groups" && r.kind === "group") ||
          (filter === "unread" && r.unread > 0)) &&
        matches(r, words),
    );
  }, [rooms, filter, query]);

  const header = (
    <View style={styles.header}>
      {rooms.length ? (
        <>
          {IOS ? null : (
            <View style={[styles.search, { backgroundColor: c.card }]}>
              <SymbolView
                name="magnifyingglass"
                size={16}
                tintColor={c.muted}
              />
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder="Search"
                placeholderTextColor={c.muted}
                style={[styles.searchInput, { color: c.foreground }]}
                clearButtonMode="while-editing"
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="search"
                accessibilityLabel="Search chats"
              />
            </View>
          )}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
            style={styles.chipRow}
          >
            {chips.map((o) => (
              <Chip
                key={o.value}
                label={o.label}
                count={o.count}
                on={filter === o.value}
                onPress={() => pickFilter(o.value)}
              />
            ))}
          </ScrollView>
        </>
      ) : null}
    </View>
  );

  return (
    <>
      <MeToolbar />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon={tb_newChat}
          tintColor={c.primary}
          accessibilityLabel="New chat"
          onPress={() => {
            haptic("tap");
            router.push("/chat/new");
          }}
        />
      </Stack.Toolbar>
      {/* iPhone: the system search bar under the large title. */}
      {IOS ? (
        <Stack.SearchBar
          placement="stacked"
          placeholder="Search"
          autoCapitalize="none"
          hideWhenScrolling={false}
          onChangeText={(e) => setText(e.nativeEvent.text)}
          onCancelButtonPress={() => setText("")}
        />
      ) : null}
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.background }}
        data={shown}
        keyExtractor={(r) => r.key}
        renderItem={({ item }) => <Row room={item} />}
        ItemSeparatorComponent={() => (
          <View style={[styles.sep, { backgroundColor: c.separator }]} />
        )}
        ListHeaderComponent={header}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <Empty>
            {q.isPending
              ? "Loading…"
              : (q.error?.message ??
                (rooms.length
                  ? query.trim()
                    ? `No chats match “${query.trim()}”.`
                    : filter === "unread"
                      ? "You're all caught up."
                      : filter === "groups"
                        ? "No group chats yet."
                        : "No chats here yet."
                  : "Chats open with people you've tagged by @username and with your groups."))}
          </Empty>
        }
        ListFooterComponent={
          !q.isPending && !rooms.length ? (
            <EmptyAction label="Add someone" href="/person/new" />
          ) : undefined
        }
        refreshControl={<PullRefresh onRefresh={() => void q.refetch()} />}
        contentContainerStyle={{ paddingBottom: 140 }}
      />
      <AddFab />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 8, gap: 10 },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 10,
    paddingHorizontal: 8,
    height: 36,
  },
  searchInput: { flex: 1, fontSize: 17, paddingVertical: 0 },
  // Full-bleed: the chips scroll past the screen's edges.
  chipRow: { marginHorizontal: -16 },
  chips: { paddingHorizontal: 16, gap: 8 },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  chipText: { fontSize: 15, fontWeight: "600" },
  chipCount: { fontWeight: "500" },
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
  sep: { height: StyleSheet.hairlineWidth, marginLeft: 76, marginRight: 16 },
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
