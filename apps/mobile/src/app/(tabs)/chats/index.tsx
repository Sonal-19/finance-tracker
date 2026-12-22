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
import { RoomRows } from "@/components/chat/room-rows";
import { EmptyAction } from "@/components/empty-action";
import { PullRefresh } from "@/components/pull-refresh";
import { SymbolView } from "@/components/symbol";
import { Empty } from "@/components/ui";
import { type ChatRoomItem, useChatRooms } from "@/lib/chat";
import { haptic } from "@/lib/haptics";
import { ANDROID, IOS } from "@/lib/platform";
import { pressedStyle, rippleClip, useRipple } from "@/lib/press";
import { useIsGuest } from "@/lib/session";
import { useColors } from "@/lib/theme";
import { useToolbarIcon } from "@/lib/toolbar-icons";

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
        // Android draws them all as one native list.
        data={ANDROID ? (shown.length ? [shown] : []) : shown.map((r) => [r])}
        keyExtractor={(rooms) => (ANDROID ? "rooms" : rooms[0]!.key)}
        renderItem={({ item }) => <RoomRows rooms={item} />}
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
