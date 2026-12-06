import * as Clipboard from "expo-clipboard";
import {
  router,
  Stack,
  useFocusEffect,
  useIsPreview,
  useLocalSearchParams,
} from "expo-router";
import { SymbolView } from "@/components/symbol";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  useAnimatedKeyboard,
  useAnimatedStyle,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PaymentCard, SplitCard, DisputeNotice } from "@/components/chat/cards";
import { SwipeReply } from "@/components/chat/swipe-reply";
import { queryClient } from "@/lib/cache";
import {
  deleteMessage,
  ensurePerson,
  fetchOlder,
  hideMessage,
  markRead,
  roomKey,
  type ShownMessage,
  stopTyping,
  typingInput,
  useChatLive,
  useChatRoom,
} from "@/lib/chat";
import { formatAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { discardOp, queueChat, retryOp, useOutbox } from "@/lib/outbox";
import { usePrefs } from "@/lib/prefs";
import { confirmBlock, reportChat } from "@/lib/safety";
import { useColors } from "@/lib/theme";
import { useToolbarIcon } from "@/lib/toolbar-icons";
import { withAlpha } from "$/lib/utils/theme";
import { showActionSheet } from "@/lib/action-sheet";

const clock = (at: unknown) =>
  new Date(String(at)).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

type Quote = { id: number; who: string; text: string };

/** +₹ they owe you / −₹ you owe, or "settled". */
function Signed({ value }: { value: number }) {
  const c = useColors();
  return (
    <Text
      style={{
        color: Math.abs(value) < 1 ? c.muted : value > 0 ? c.income : c.expense,
        fontSize: 15,
        fontWeight: "600",
        fontVariant: ["tabular-nums"],
      }}
    >
      {Math.abs(value) < 1
        ? "settled"
        : `${value > 0 ? "+" : "−"}${formatAmount(Math.abs(value))}`}
    </Text>
  );
}

/** A chat room: messages, bill and payment cards, the balance between you. */
export default function ChatRoomScreen() {
  const c = useColors();
  const tb_arrowshape_turn_up_left = useToolbarIcon("arrowshape.turn.up.left");
  const tb_doc_on_doc = useToolbarIcon("doc.on.doc");
  const tb_trash = useToolbarIcon("trash");
  const tb_exclamationmark_bubble = useToolbarIcon("exclamationmark.bubble");
  const tb_ellipsis_circle = useToolbarIcon("ellipsis.circle");
  const insets = useSafeAreaInsets();
  const { key } = useLocalSearchParams<{ key: string }>();
  const q = useChatRoom(key);
  const typers = useChatLive((s) => s.typing[key]);
  const ops = useOutbox((s) => s.ops);
  const [text, setText] = useState("");
  const [reply, setReply] = useState<Quote | null>(null);
  /** Selection mode (long press): ids of the picked messages. */
  const [picked, setPicked] = useState<number[]>([]);
  const selecting = picked.length > 0;
  /** The group owner's per-member breakdown under the balance strip. */
  const [open, setOpen] = useState(false);
  const swipe = usePrefs((s) => s.swipe);
  const kb = useAnimatedKeyboard();
  const lift = useAnimatedStyle(() => ({ paddingBottom: kb.height.value }));
  // The home-indicator inset only matters while the keyboard is down.
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardWillShow", () =>
      setKeyboard(true),
    );
    const hide = Keyboard.addListener("keyboardWillHide", () =>
      setKeyboard(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const d = q.data;

  // Newest at the bottom; the list is inverted.
  const items = useMemo(() => [...q.messages].reverse(), [q.messages]);
  const newestReal = useMemo(
    () => q.messages.reduce((a, m) => (m.id > a ? m.id : a), 0),
    [q.messages],
  );
  // A peek from the chat list (touch and hold) doesn't count as read.
  const preview = useIsPreview();
  useEffect(() => {
    if (newestReal > 0 && !preview) markRead(key, newestReal);
  }, [key, newestReal, preview]);
  useEffect(() => () => stopTyping(), []);
  // Coming back from a bill or payment: show the latest balance and cards.
  useFocusEffect(
    useCallback(() => {
      void queryClient.invalidateQueries({ queryKey: roomKey(key) });
    }, [key]),
  );

  const send = () => {
    const body = text.trim();
    if (!body) return;
    haptic("tap");
    queueChat(key, body, reply?.id);
    setText("");
    setReply(null);
    stopTyping();
  };

  const startReply = (m: ShownMessage) =>
    setReply({
      id: m.id,
      who: m.mine ? "You" : (m.sender?.name ?? ""),
      text: m.kind === "text" ? m.body : (m.split?.description ?? "Payment"),
    });

  /** A message not sent yet: try again or drop it. */
  const unsent = (m: ShownMessage) => {
    const op = ops.find((o) => o.kind === "chat.send" && o.tempId === m.id);
    if (!op) return;
    showActionSheet(
      {
        title: m._error ?? "Waiting to send",
        options: ["Try again", "Delete", "Cancel"],
        destructiveButtonIndex: 1,
        cancelButtonIndex: 2,
      },
      (i) => {
        if (i === 0) retryOp(op.opId);
        if (i === 1) discardOp(op.opId);
      },
    );
  };

  const toggle = (m: ShownMessage) => {
    haptic("select");
    setPicked((p) =>
      p.includes(m.id) ? p.filter((id) => id !== m.id) : [...p, m.id],
    );
  };
  /** Long press: starts selection mode (or adds to it). */
  const hold = (m: ShownMessage) => {
    if (m.id < 0) return unsent(m);
    if (selecting) return toggle(m);
    haptic("medium");
    Keyboard.dismiss();
    setPicked([m.id]);
  };
  const tap = (m: ShownMessage) => {
    if (selecting) {
      if (m.id > 0) toggle(m);
      return;
    }
    if (m.id < 0) unsent(m);
  };

  const chosen = q.messages.filter((m) => picked.includes(m.id));
  const texts = chosen.filter((m) => m.kind === "text" && !m.deleted);
  const canCopy = chosen.length > 0 && texts.length === chosen.length;
  const canUnsend =
    chosen.length > 0 &&
    chosen.every((m) => m.mine && m.kind === "text" && !m.deleted);
  const done = () => setPicked([]);
  const refreshRoom = () =>
    queryClient.invalidateQueries({ queryKey: roomKey(key) });
  const removeChosen = (everyone: boolean) => {
    const ids = chosen.map((m) => m.id);
    done();
    haptic("success");
    void Promise.all(
      ids.map((id) => (everyone ? deleteMessage(id) : hideMessage(id))),
    )
      .then(refreshRoom)
      .catch((e: Error) => {
        void refreshRoom();
        Alert.alert("Couldn't delete", e.message);
      });
  };

  const groupOwner = d?.room.kind === "group" && d.room.isOwner;
  const groupQuery = d?.room.groupId ? `&groupId=${d.room.groupId}` : "";
  /** Settle up: with the other person, or (group owner) one member. */
  const settle = async (memberPersonId?: number) => {
    if (!d) return;
    if (groupOwner) {
      const owing = d.balance.members.filter((m) => Math.abs(m.net) >= 1);
      const only = owing.length === 1 ? owing[0] : undefined;
      const pid = memberPersonId ?? only?.personId;
      if (pid) router.push(`/settle?personId=${pid}${groupQuery}`);
      else setOpen(true);
      return;
    }
    try {
      const personId =
        d.balance.myPersonId ??
        (await ensurePerson(
          d.balance.kind === "direct" ? key : `u${d.balance.other.id}`,
        ));
      router.push(`/settle?personId=${personId}${groupQuery}`);
    } catch (e) {
      Alert.alert("Couldn't open", (e as Error).message);
    }
  };
  const addBill = async () => {
    if (!d) return;
    if (d.room.groupId) {
      router.push(`/bill?groupId=${d.room.groupId}`);
      return;
    }
    try {
      const personId = d.balance.myPersonId ?? (await ensurePerson(key));
      router.push(`/bill?personId=${personId}`);
    } catch (e) {
      Alert.alert("Couldn't open", (e as Error).message);
    }
  };

  const typing = Object.values(typers ?? {});
  const net = d?.balance.net ?? 0;
  const tick = (m: ShownMessage) => {
    if (!m.mine || m.kind !== "text") return "";
    if (m._sync === "failed") return " · Not sent";
    if (m._sync) return " · Sending";
    if (d?.seen && m.id <= d.seen) return " · Seen";
    if (d?.delivered && m.id <= d.delivered) return " · Delivered";
    return " · Sent";
  };

  const bubble = (m: ShownMessage) => {
    if (m.kind === "split")
      return (
        <View style={styles.cardWrap}>
          <SplitCard m={m} />
        </View>
      );
    if (m.kind === "settlement")
      return (
        <View style={styles.cardWrap}>
          <PaymentCard m={m} />
        </View>
      );
    if (m.kind === "dispute") return <DisputeNotice m={m} />;
    if (m.kind !== "text")
      return <Text style={[styles.system, { color: c.muted }]}>{m.body}</Text>;
    const mine = m.mine;
    return (
      <View
        style={[
          styles.bubbleRow,
          { justifyContent: mine ? "flex-end" : "flex-start" },
        ]}
      >
        <View
          style={[
            styles.bubble,
            {
              backgroundColor: mine ? c.primary : c.card,
              opacity: m._sync ? 0.7 : 1,
            },
          ]}
        >
          {!mine && d?.room.kind === "group" && m.sender ? (
            <Text style={{ color: c.primary, fontSize: 13, fontWeight: "600" }}>
              {m.sender.name}
            </Text>
          ) : null}
          {m.replyTo ? (
            <View
              style={[
                styles.quote,
                { borderLeftColor: mine ? c.onPrimary : c.primary },
              ]}
            >
              <Text
                style={{
                  color: mine ? c.onPrimary : c.primary,
                  fontSize: 12,
                  fontWeight: "600",
                }}
              >
                {m.replyTo.mine ? "You" : m.replyTo.senderName}
              </Text>
              <Text
                style={{
                  color: mine ? withAlpha(c.onPrimary, 0.85) : c.muted,
                  fontSize: 13,
                }}
                numberOfLines={2}
              >
                {m.replyTo.preview}
              </Text>
            </View>
          ) : null}
          <Text
            style={{
              color: mine ? c.onPrimary : c.foreground,
              fontSize: 16,
              fontStyle: m.deleted ? "italic" : "normal",
            }}
          >
            {m.deleted ? "This message was deleted" : m.body}
          </Text>
          <Text
            style={{
              color: mine ? withAlpha(c.onPrimary, 0.75) : c.muted,
              fontSize: 11,
              alignSelf: "flex-end",
            }}
          >
            {clock(m.createdAt)}
            {tick(m)}
          </Text>
        </View>
      </View>
    );
  };

  const render = ({ item: m }: { item: ShownMessage }) => {
    const on = picked.includes(m.id);
    const content = bubble(m);
    if (!content) return null;
    return (
      <SwipeReply
        enabled={swipe && !selecting && m.id > 0 && !m.deleted}
        onReply={() => startReply(m)}
      >
        <Pressable
          onLongPress={() => hold(m)}
          onPress={() => tap(m)}
          delayLongPress={350}
          style={[
            styles.pickRow,
            on && { backgroundColor: withAlpha(c.primary, 0.14) },
          ]}
          accessibilityState={selecting ? { selected: on } : undefined}
        >
          {selecting ? (
            <SymbolView
              name={on ? "checkmark.circle.fill" : "circle"}
              size={22}
              tintColor={on ? c.primary : c.muted}
            />
          ) : null}
          <View style={{ flex: 1 }}>{content}</View>
        </Pressable>
      </SwipeReply>
    );
  };

  return (
    <>
      {selecting ? (
        <Stack.Toolbar placement="right">
          {picked.length === 1 ? (
            <Stack.Toolbar.Button
              icon={tb_arrowshape_turn_up_left}
              accessibilityLabel="Reply"
              onPress={() => {
                if (chosen[0]) startReply(chosen[0]);
                done();
              }}
            />
          ) : null}
          {canCopy ? (
            <Stack.Toolbar.Button
              icon={tb_doc_on_doc}
              accessibilityLabel="Copy"
              onPress={() => {
                void Clipboard.setStringAsync(
                  texts.map((m) => m.body).join("\n"),
                );
                haptic("success");
                done();
              }}
            />
          ) : null}
          <Stack.Toolbar.Menu icon={tb_trash} accessibilityLabel="Delete">
            <Stack.Toolbar.MenuAction
              icon="eye.slash"
              destructive
              onPress={() => removeChosen(false)}
            >
              Delete for me
            </Stack.Toolbar.MenuAction>
            {canUnsend ? (
              <Stack.Toolbar.MenuAction
                icon="trash"
                destructive
                onPress={() => removeChosen(true)}
              >
                Delete for everyone
              </Stack.Toolbar.MenuAction>
            ) : null}
          </Stack.Toolbar.Menu>
          {chosen.some((m) => !m.mine) ? (
            <Stack.Toolbar.Button
              icon={tb_exclamationmark_bubble}
              accessibilityLabel="Report"
              onPress={() => {
                void reportChat(
                  d?.room.title ?? "",
                  chosen.map((m) => ({
                    who: m.mine ? "Me" : (m.sender?.name ?? "Them"),
                    text:
                      m.kind === "text"
                        ? m.body
                        : (m.split?.description ?? m.kind),
                  })),
                );
                done();
              }}
            />
          ) : null}
        </Stack.Toolbar>
      ) : d ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Menu
            icon={tb_ellipsis_circle}
            accessibilityLabel="More"
          >
            <Stack.Toolbar.MenuAction
              icon="exclamationmark.bubble"
              onPress={() =>
                void reportChat(
                  d.room.title,
                  q.messages
                    .filter((m) => !m.mine && m.kind === "text" && !m.deleted)
                    .slice(-5)
                    .map((m) => ({
                      who: m.sender?.name ?? d.room.title,
                      text: m.body,
                    })),
                )
              }
            >
              Report
            </Stack.Toolbar.MenuAction>
            {d.room.kind === "direct" && d.balance.other.username ? (
              <Stack.Toolbar.MenuAction
                icon="hand.raised"
                destructive
                onPress={() =>
                  confirmBlock(
                    d.balance.other.username ?? "",
                    d.balance.other.name,
                  )
                }
              >
                {`Block ${d.balance.other.name.split(" ")[0]}`}
              </Stack.Toolbar.MenuAction>
            ) : null}
          </Stack.Toolbar.Menu>
        </Stack.Toolbar>
      ) : null}
      <Stack.Screen
        options={{
          title: d?.room.title ?? "",
          headerBackVisible: !selecting,
          gestureEnabled: !selecting,
          headerLeft: selecting
            ? () => (
                <Pressable onPress={done} hitSlop={10}>
                  <Text style={{ color: c.primary, fontSize: 17 }}>Cancel</Text>
                </Pressable>
              )
            : undefined,
          headerTitle: selecting
            ? () => (
                <Text
                  style={{
                    color: c.foreground,
                    fontSize: 17,
                    fontWeight: "600",
                  }}
                >
                  {picked.length} selected
                </Text>
              )
            : () => (
                <View style={{ alignItems: "center" }}>
                  <Text
                    style={{
                      color: c.foreground,
                      fontSize: 17,
                      fontWeight: "600",
                    }}
                  >
                    {d?.room.title ?? ""}
                  </Text>
                  <Text
                    style={{
                      color: typing.length ? c.primary : c.muted,
                      fontSize: 12,
                    }}
                  >
                    {typing.length ? "typing…" : (d?.room.subtitle ?? "")}
                  </Text>
                </View>
              ),
        }}
      />
      {/* Follows the keyboard frame by frame (and always lets go when it
          hides, unlike KeyboardAvoidingView under a sheet). */}
      <Animated.View style={[{ flex: 1, backgroundColor: c.background }, lift]}>
        {d ? (
          <View
            style={[
              styles.strip,
              { backgroundColor: c.card, borderBottomColor: c.border },
            ]}
          >
            <Pressable
              onPress={() => {
                haptic("select");
                setOpen((o) => !o);
              }}
              style={styles.stripMain}
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              accessibilityHint="Shows how the balance adds up"
            >
              <Text
                style={{
                  flexShrink: 1,
                  color:
                    Math.abs(net) < 1
                      ? c.muted
                      : net > 0
                        ? c.income
                        : c.expense,
                  fontSize: 15,
                  fontWeight: "600",
                }}
                numberOfLines={1}
              >
                {Math.abs(net) < 1
                  ? "All settled"
                  : net > 0
                    ? `${groupOwner ? "They owe you" : "Owes you"} ${formatAmount(net)}`
                    : `You owe ${formatAmount(-net)}`}
              </Text>
              <SymbolView
                name={open ? "chevron.up" : "chevron.down"}
                size={12}
                tintColor={c.muted}
              />
            </Pressable>
            {d.room.isOwner ? (
              <Pressable onPress={() => void addBill()} hitSlop={8}>
                <Text
                  style={{ color: c.primary, fontSize: 15, fontWeight: "600" }}
                >
                  Add bill
                </Text>
              </Pressable>
            ) : null}
            {Math.abs(net) >= 1 ? (
              <Pressable onPress={() => void settle()} hitSlop={8}>
                <Text
                  style={{ color: c.primary, fontSize: 15, fontWeight: "600" }}
                >
                  Settle up
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {d && open ? (
          <View
            style={[
              styles.breakdown,
              { backgroundColor: c.card, borderBottomColor: c.border },
            ]}
          >
            {groupOwner ? (
              d.balance.members.length ? (
                d.balance.members.map((m) => (
                  <View key={m.personId} style={styles.memberRow}>
                    <Text
                      style={{ flex: 1, color: c.foreground, fontSize: 15 }}
                      numberOfLines={1}
                    >
                      {m.name}
                    </Text>
                    <Text
                      style={{
                        color:
                          Math.abs(m.net) < 1
                            ? c.muted
                            : m.net > 0
                              ? c.income
                              : c.expense,
                        fontSize: 15,
                        fontWeight: "600",
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {Math.abs(m.net) < 1
                        ? "settled"
                        : `${m.net > 0 ? "+" : "−"}${formatAmount(Math.abs(m.net))}`}
                    </Text>
                    <Pressable
                      onPress={() => void settle(m.personId)}
                      disabled={Math.abs(m.net) < 1}
                      hitSlop={8}
                    >
                      <Text
                        style={{
                          color: Math.abs(m.net) < 1 ? c.muted : c.primary,
                          fontSize: 15,
                          fontWeight: "600",
                        }}
                      >
                        Settle
                      </Text>
                    </Pressable>
                  </View>
                ))
              ) : (
                <Text style={{ color: c.muted, fontSize: 14 }}>
                  No members yet.
                </Text>
              )
            ) : (
              <>
                <View style={styles.memberRow}>
                  <Text style={{ flex: 1, color: c.foreground, fontSize: 15 }}>
                    From your bills with them
                  </Text>
                  <Signed value={d.balance.fromMyBooks} />
                </View>
                <View style={styles.memberRow}>
                  <Text style={{ flex: 1, color: c.foreground, fontSize: 15 }}>
                    From {d.balance.other.name.split(" ")[0]}'s bills with you
                  </Text>
                  <Signed value={d.balance.fromTheirBooks} />
                </View>
              </>
            )}
            <Text style={{ color: c.muted, fontSize: 12 }}>
              {groupOwner
                ? "Overall with each member, across all bills and groups, the same as on the group page. Payments anyone records count here."
                : d.room.kind === "group"
                  ? `Everything between you and ${d.balance.other.name.split(" ")[0]}, this group and any other bills. Payments either of you records count here.`
                  : "Every bill and payment between you, whoever recorded it."}
            </Text>
          </View>
        ) : null}
        <FlatList
          inverted
          data={items}
          keyExtractor={(m) => String(m.id)}
          extraData={picked}
          renderItem={render}
          contentContainerStyle={{ padding: 12, gap: 6 }}
          onEndReached={() => void fetchOlder(key).catch(() => {})}
          onEndReachedThreshold={0.3}
          ListEmptyComponent={
            <Text
              style={[
                styles.system,
                { color: c.muted, transform: [{ scaleY: -1 }] },
              ]}
            >
              {q.isPending ? "Loading…" : (q.error?.message ?? "Say hi 👋")}
            </Text>
          }
          keyboardDismissMode="interactive"
        />
        {typing.length ? (
          <Text
            style={{
              color: c.muted,
              fontSize: 13,
              paddingHorizontal: 16,
              paddingBottom: 4,
            }}
          >
            {typing.map((n) => n.split(" ")[0]).join(", ")} typing…
          </Text>
        ) : null}
        {reply ? (
          <View
            style={[
              styles.replyBar,
              { backgroundColor: c.card, borderTopColor: c.border },
            ]}
          >
            <View
              style={[styles.quote, { flex: 1, borderLeftColor: c.primary }]}
            >
              <Text
                style={{ color: c.primary, fontSize: 12, fontWeight: "600" }}
              >
                {reply.who}
              </Text>
              <Text style={{ color: c.muted, fontSize: 13 }} numberOfLines={1}>
                {reply.text}
              </Text>
            </View>
            <Pressable
              onPress={() => setReply(null)}
              hitSlop={10}
              accessibilityLabel="Cancel reply"
            >
              <SymbolView
                name="xmark.circle.fill"
                size={20}
                tintColor={c.muted}
              />
            </Pressable>
          </View>
        ) : null}
        <View
          style={[
            styles.composer,
            {
              backgroundColor: c.card,
              borderTopColor: c.border,
              paddingBottom: keyboard ? 8 : Math.max(insets.bottom, 8),
            },
          ]}
        >
          <TextInput
            value={text}
            onChangeText={(v) => {
              setText(v);
              typingInput(key, v);
            }}
            onBlur={stopTyping}
            placeholder="Message"
            placeholderTextColor={c.muted}
            multiline
            maxLength={4000}
            style={[
              styles.input,
              { color: c.foreground, backgroundColor: c.background },
            ]}
          />
          <Pressable
            onPress={send}
            disabled={!text.trim()}
            style={[
              styles.send,
              { backgroundColor: text.trim() ? c.primary : c.border },
            ]}
            accessibilityLabel="Send"
          >
            <SymbolView name="arrow.up" size={18} tintColor={c.onPrimary} />
          </Pressable>
        </View>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  strip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  stripMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 6 },
  breakdown: {
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  memberRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  pickRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  bubbleRow: { flexDirection: "row" },
  bubble: {
    maxWidth: "80%",
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 2,
  },
  quote: { borderLeftWidth: 3, paddingLeft: 8, marginBottom: 4 },
  system: { textAlign: "center", fontSize: 13, paddingVertical: 6 },
  cardWrap: { alignItems: "center" },
  replyBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  input: {
    flex: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingTop: 9,
    paddingBottom: 9,
    fontSize: 16,
    maxHeight: 120,
  },
  send: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
});
