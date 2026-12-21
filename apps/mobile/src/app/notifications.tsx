import { type Href, router, Stack } from "expo-router";
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { PullRefresh } from "@/components/pull-refresh";
import { type SFSymbol, SymbolView } from "@/components/symbol";
import { Empty } from "@/components/ui";
import { ZoomLink } from "@/components/zoom-link";
import { showActionSheet } from "@/lib/action-sheet";
import { haptic } from "@/lib/haptics";
import { type Notice, useInbox, useInboxChange } from "@/lib/notifications";
import { useRipple, useTapGuard } from "@/lib/press";
import { appPathFor } from "@/lib/push";
import { useColors } from "@/lib/theme";
import { useToolbarIcon } from "@/lib/toolbar-icons";

const ICON: Record<string, SFSymbol> = {
  recurring: "arrow.triangle.2.circlepath",
  reminder: "bell.fill",
  payment: "indianrupeesign.circle.fill",
  shared: "person.2.fill",
  chat: "bubble.left.fill",
};

/** "5 min ago", "Yesterday", "3 Dec". */
function ago(at: unknown) {
  const d = new Date(String(at));
  const ms = Date.now() - d.getTime();
  if (ms < 60_000) return "Just now";
  if (ms < 3600_000) return `${Math.round(ms / 60_000)} min ago`;
  if (ms < 86_400_000 && d.getDate() === new Date().getDate())
    return d.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  if (ms < 2 * 86_400_000) return "Yesterday";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/**
 * The inbox: every reminder, payment report and shared change that was
 * sent. Tap opens it (and marks it read); touch and hold for Mark as
 * read / unread and Remove.
 */
export default function NotificationsScreen() {
  const c = useColors();
  const tap = useTapGuard();
  const ripple = useRipple();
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
        data={items}
        keyExtractor={(n) => String(n.id)}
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
          <ZoomLink href={target(n)} onPress={() => markRead(n)}>
            <Pressable
              onPressIn={tap.onPressIn}
              onPress={(e) => {
                if (tap.moved(e)) e.preventDefault();
                else if (!target(n)) markRead(n);
              }}
              onLongPress={() => menu(n)}
              delayLongPress={300}
              android_ripple={ripple}
            >
              {({ pressed }) => (
                <View
                  style={[
                    styles.row,
                    {
                      backgroundColor:
                        pressed && !ripple ? c.border : c.background,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.icon,
                      { backgroundColor: n.readAt ? c.card : c.primary },
                    ]}
                  >
                    <SymbolView
                      name={ICON[n.kind] ?? "bell.fill"}
                      size={18}
                      tintColor={n.readAt ? c.muted : c.onPrimary}
                    />
                  </View>
                  <View style={styles.text}>
                    <View style={styles.top}>
                      <Text
                        style={[
                          styles.title,
                          {
                            color: c.foreground,
                            fontWeight: n.readAt ? "500" : "700",
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {n.title}
                      </Text>
                      <Text style={{ color: c.muted, fontSize: 13 }}>
                        {ago(n.createdAt)}
                      </Text>
                    </View>
                    <Text
                      style={{ color: c.muted, fontSize: 14 }}
                      numberOfLines={3}
                    >
                      {n.body}
                    </Text>
                  </View>
                  {n.readAt ? null : (
                    <View
                      style={[styles.dot, { backgroundColor: c.primary }]}
                    />
                  )}
                </View>
              )}
            </Pressable>
          </ZoomLink>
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
  row: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: "flex-start",
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flex: 1, gap: 3 },
  top: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { flex: 1, fontSize: 16 },
  dot: { width: 9, height: 9, borderRadius: 5, marginTop: 14 },
  sep: { height: StyleSheet.hairlineWidth, marginLeft: 64 },
  empty: { alignItems: "center", gap: 8, padding: 40 },
});
