import * as Clipboard from "expo-clipboard";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useMemo, useState } from "react";
import {
  ActionSheetIOS,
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
import { formatAmount, formatDay } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { discardOp, queueChat, retryOp, useOutbox } from "@/lib/outbox";
import { useColors } from "@/lib/theme";

const clock = (at: unknown) =>
  new Date(String(at)).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

type Quote = { id: number; who: string; text: string };

/** A bill card: what it was, who paid, and what it means for you. */
function SplitCard({ m }: { m: ShownMessage }) {
  const c = useColors();
  const s = m.split;
  const meta = (m.meta ?? {}) as {
    action?: string;
    description?: string;
    total?: number;
  };
  if (!s)
    return (
      <Text style={[styles.system, { color: c.muted }]}>
        Bill {meta.action === "deleted" ? "deleted" : "changed"}:{" "}
        {meta.description ?? ""} {meta.total ? formatAmount(meta.total) : ""}
      </Text>
    );
  const effect = s.myEffect;
  return (
    <View
      style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}
    >
      <View style={styles.cardTop}>
        <SymbolView name="receipt.fill" size={18} tintColor={c.primary} />
        <Text
          style={[styles.cardTitle, { color: c.foreground }]}
          numberOfLines={2}
        >
          {s.description}
        </Text>
        <Text style={[styles.cardTotal, { color: c.foreground }]}>
          {formatAmount(s.total)}
        </Text>
      </View>
      <Text style={{ color: c.muted, fontSize: 13 }}>
        {formatDay(s.date)} ·{" "}
        {s.paidBy.isMe ? "You paid" : `${s.paidBy.name} paid`}
        {meta.action && meta.action !== "created" ? ` · ${meta.action}` : ""}
      </Text>
      {s.shares.map((x, i) => (
        <View key={i} style={styles.shareRow}>
          <Text style={{ color: c.foreground, fontSize: 14 }}>
            {x.isMe ? "You" : x.name}
          </Text>
          <Text
            style={{
              color: c.muted,
              fontSize: 14,
              fontVariant: ["tabular-nums"],
            }}
          >
            {formatAmount(x.amount)}
          </Text>
        </View>
      ))}
      {Math.abs(effect) >= 1 ? (
        <Text
          style={{
            color: effect > 0 ? c.income : c.expense,
            fontWeight: "600",
            fontSize: 14,
          }}
        >
          {effect > 0
            ? `You get back ${formatAmount(effect)}`
            : `You owe ${formatAmount(-effect)}`}
        </Text>
      ) : null}
      {s.disputes.length ? (
        <Text style={{ color: c.expense, fontSize: 13 }}>
          Questioned by {s.disputes.map((d) => d.name).join(", ")}
        </Text>
      ) : null}
    </View>
  );
}

function PaymentCard({ m }: { m: ShownMessage }) {
  const c = useColors();
  const meta = (m.meta ?? {}) as {
    amount?: number;
    from?: { name?: string; userId?: number | null } | string;
    to?: { name?: string; userId?: number | null } | string;
    removed?: boolean;
  };
  const nameOf = (x: typeof meta.from) =>
    typeof x === "string" ? x : (x?.name ?? "Someone");
  return (
    <View
      style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}
    >
      <View style={styles.cardTop}>
        <SymbolView
          name="indianrupeesign.circle.fill"
          size={18}
          tintColor={c.income}
        />
        <Text style={[styles.cardTitle, { color: c.foreground }]}>
          {nameOf(meta.from)} paid {nameOf(meta.to)}
        </Text>
        <Text
          style={[
            styles.cardTotal,
            {
              color: c.foreground,
              textDecorationLine: meta.removed ? "line-through" : "none",
            },
          ]}
        >
          {formatAmount(meta.amount ?? 0)}
        </Text>
      </View>
      {meta.removed ? (
        <Text style={{ color: c.muted, fontSize: 13 }}>Payment removed</Text>
      ) : null}
    </View>
  );
}

/** A chat room: messages, bill and payment cards, the balance between you. */
export default function ChatRoomScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { key } = useLocalSearchParams<{ key: string }>();
  const q = useChatRoom(key);
  const typers = useChatLive((s) => s.typing[key]);
  const ops = useOutbox((s) => s.ops);
  const [text, setText] = useState("");
  const [reply, setReply] = useState<Quote | null>(null);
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
  useEffect(() => {
    if (newestReal > 0) markRead(key, newestReal);
  }, [key, newestReal]);
  useEffect(() => () => stopTyping(), []);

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

  const actions = (m: ShownMessage) => {
    if (m.id < 0) {
      // Not sent yet.
      const op = ops.find((o) => o.kind === "chat.send" && o.tempId === m.id);
      if (!op) return;
      ActionSheetIOS.showActionSheetWithOptions(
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
      return;
    }
    haptic("medium");
    const canUnsend = m.mine && m.kind === "text" && !m.deleted;
    const options = [
      "Reply",
      ...(m.kind === "text" && !m.deleted ? ["Copy"] : []),
      "Delete for me",
      ...(canUnsend ? ["Delete for everyone"] : []),
      "Cancel",
    ];
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options,
        cancelButtonIndex: options.length - 1,
        destructiveButtonIndex: options
          .map((o, i) => (o.startsWith("Delete") ? i : -1))
          .filter((i) => i >= 0),
      },
      (i) => {
        const pick = options[i];
        if (pick === "Reply") startReply(m);
        if (pick === "Copy") void Clipboard.setStringAsync(m.body);
        if (pick === "Delete for me")
          void hideMessage(m.id)
            .then(() =>
              queryClient.invalidateQueries({ queryKey: roomKey(key) }),
            )
            .catch((e: Error) => Alert.alert("Couldn't delete", e.message));
        if (pick === "Delete for everyone")
          void deleteMessage(m.id)
            .then(() =>
              queryClient.invalidateQueries({ queryKey: roomKey(key) }),
            )
            .catch((e: Error) => Alert.alert("Couldn't delete", e.message));
      },
    );
  };

  const settle = async () => {
    if (!d) return;
    try {
      const personId =
        d.balance.kind === "direct"
          ? (d.balance.myPersonId ?? (await ensurePerson(key)))
          : null;
      if (personId) router.push(`/settle?personId=${personId}`);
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

  const render = ({ item: m }: { item: ShownMessage }) => {
    if (m.kind === "split")
      return (
        <Pressable onLongPress={() => actions(m)} style={styles.cardWrap}>
          <SplitCard m={m} />
        </Pressable>
      );
    if (m.kind === "settlement")
      return (
        <Pressable onLongPress={() => actions(m)} style={styles.cardWrap}>
          <PaymentCard m={m} />
        </Pressable>
      );
    if (m.kind !== "text")
      return <Text style={[styles.system, { color: c.muted }]}>{m.body}</Text>;
    const mine = m.mine;
    return (
      <Pressable
        onLongPress={() => actions(m)}
        onPress={m.id < 0 ? () => actions(m) : undefined}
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
                { borderLeftColor: mine ? "#fff" : c.primary },
              ]}
            >
              <Text
                style={{
                  color: mine ? "#fff" : c.primary,
                  fontSize: 12,
                  fontWeight: "600",
                }}
              >
                {m.replyTo.mine ? "You" : m.replyTo.senderName}
              </Text>
              <Text
                style={{
                  color: mine ? "rgba(255,255,255,0.85)" : c.muted,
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
              color: mine ? "#fff" : c.foreground,
              fontSize: 16,
              fontStyle: m.deleted ? "italic" : "normal",
            }}
          >
            {m.deleted ? "This message was deleted" : m.body}
          </Text>
          <Text
            style={{
              color: mine ? "rgba(255,255,255,0.75)" : c.muted,
              fontSize: 11,
              alignSelf: "flex-end",
            }}
          >
            {clock(m.createdAt)}
            {tick(m)}
          </Text>
        </View>
      </Pressable>
    );
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: d?.room.title ?? "",
          headerTitle: () => (
            <View style={{ alignItems: "center" }}>
              <Text
                style={{ color: c.foreground, fontSize: 17, fontWeight: "600" }}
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
            <Text
              style={{
                flex: 1,
                color:
                  Math.abs(net) < 1 ? c.muted : net > 0 ? c.income : c.expense,
                fontSize: 15,
                fontWeight: "600",
              }}
            >
              {Math.abs(net) < 1
                ? "All settled"
                : net > 0
                  ? `${d.room.kind === "group" ? "They owe you" : "Owes you"} ${formatAmount(net)}`
                  : `You owe ${formatAmount(-net)}`}
            </Text>
            {d.room.isOwner ? (
              <Pressable onPress={() => void addBill()} hitSlop={8}>
                <Text
                  style={{ color: c.primary, fontSize: 15, fontWeight: "600" }}
                >
                  Add bill
                </Text>
              </Pressable>
            ) : null}
            {d.balance.kind === "direct" ? (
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
        <FlatList
          inverted
          data={items}
          keyExtractor={(m) => String(m.id)}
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
            <SymbolView name="arrow.up" size={18} tintColor="#fff" />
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
  card: {
    width: "88%",
    borderRadius: 16,
    padding: 12,
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  cardTitle: { flex: 1, fontSize: 16, fontWeight: "600" },
  cardTotal: { fontSize: 16, fontWeight: "700", fontVariant: ["tabular-nums"] },
  shareRow: { flexDirection: "row", justifyContent: "space-between" },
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
