import { type Href, router, Stack } from "expo-router";
import { Alert, FlatList, StyleSheet, Text, View } from "react-native";

import { NoticeRows } from "@/components/notice-rows";
import { PullRefresh } from "@/components/pull-refresh";
import { SymbolView } from "@/components/symbol";
import { Empty } from "@/components/ui";
import { showActionSheet } from "@/lib/action-sheet";
import { haptic } from "@/lib/haptics";
import { type Notice, useInbox, useInboxChange } from "@/lib/notifications";
import { ANDROID } from "@/lib/platform";
import { appPathFor } from "@/lib/push";
import { useColors } from "@/lib/theme";
import { useToolbarIcon } from "@/lib/toolbar-icons";

/**
 * The inbox: every reminder, payment report and shared change that was
 * sent. Tap opens it (and marks it read); touch and hold for Mark as
 * read / unread and Remove.
 */
export default function NotificationsScreen() {
  const c = useColors();
  const tb_ellipsis = useToolbarIcon("ellipsis");
  const q = useInbox();
  const change = useInboxChange();
  const items = q.data?.items ?? [];
  const unread = q.data?.unread ?? 0;

  // Read on tap; the screen it points to opens with the zoom from the row.
  const markRead = (n: Notice) => {
    haptic("tap");
    if (!n.readAt) change.mutate({ kind: "read", ids: [n.id] });
  };
  const target = (n: Notice) => {
    const path = appPathFor(n.url);
    return path && path !== "/notifications" ? (path as Href) : undefined;
  };

  const menu = (n: Notice) => {
    haptic("medium");
    const options = [
      n.readAt ? "Mark as unread" : "Mark as read",
      "Remove",
      "Cancel",
    ];
    showActionSheet(
      {
        title: n.title,
        options,
        cancelButtonIndex: 2,
        destructiveButtonIndex: 1,
      },
      (i) => {
        if (i === 0)
          change.mutate(
            n.readAt
              ? { kind: "unread", ids: [n.id] }
              : { kind: "read", ids: [n.id] },
          );
        if (i === 1) change.mutate({ kind: "remove", id: n.id });
      },
    );
  };

  return (
    <>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu icon={tb_ellipsis} accessibilityLabel="More">
          <Stack.Toolbar.MenuAction
            icon="checkmark.circle"
            disabled={!unread}
            onPress={() => change.mutate({ kind: "read" })}
          >
            Mark all as read
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="bell.badge"
            onPress={() => router.push("/reminders")}
          >
            Reminders
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="trash"
            destructive
            disabled={!items.length}
            onPress={() =>
              Alert.alert("Clear all notifications?", undefined, [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Clear",
                  style: "destructive",
                  onPress: () => change.mutate({ kind: "clear" }),
                },
              ])
            }
          >
            Clear all
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.background }}
        // Android draws them all as one native list.
        data={ANDROID ? (items.length ? [items] : []) : items.map((n) => [n])}
        keyExtractor={(n) => (ANDROID ? "all" : String(n[0]!.id))}
        refreshControl={<PullRefresh onRefresh={() => void q.refetch()} />}
        ListHeaderComponent={
          // Always there (an empty line when all is read): adding or
          // removing it makes the large title jump.
          <Text style={[styles.count, { color: c.muted }]}>
            {unread ? `${unread} unread` : items.length ? "All read" : " "}
          </Text>
        }
        ItemSeparatorComponent={() => (
          <View style={[styles.sep, { backgroundColor: c.border }]} />
        )}
        renderItem={({ item: n }) => (
          <NoticeRows
            items={n}
            target={target}
            onOpen={markRead}
            onMenu={menu}
          />
        )}
        ListEmptyComponent={
          q.isPending ? (
            <Empty>Loading…</Empty>
          ) : (
            <View style={styles.empty}>
              <SymbolView name="bell.slash" size={44} tintColor={c.muted} />
              <Text
                style={{ color: c.foreground, fontSize: 17, fontWeight: "600" }}
              >
                You're all caught up
              </Text>
              <Text style={{ color: c.muted, textAlign: "center" }}>
                Reminders, payments people report and changes to what's shared
                with you show up here.
              </Text>
            </View>
          )
        }
        contentContainerStyle={{ paddingBottom: 60 }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  count: {
    fontSize: 13,
    fontWeight: "600",
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  sep: { height: StyleSheet.hairlineWidth, marginLeft: 64 },
  empty: { alignItems: "center", gap: 8, padding: 40 },
});
