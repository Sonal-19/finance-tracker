import { withAlpha } from "$/lib/utils/theme";
import {
  router,
  Stack,
  useFocusEffect,
  useIsPreview,
  useLocalSearchParams,
} from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated from "react-native-reanimated";

import { BalanceStrip } from "@/components/chat/balance-strip";
import { Composer, type Quote } from "@/components/chat/composer";
import { MessageBubble } from "@/components/chat/message-bubble";
import { RoomTitle } from "@/components/chat/room-title";
import { RoomToolbars } from "@/components/chat/room-toolbars";
import { SwipeReply } from "@/components/chat/swipe-reply";
import { NativeButton } from "@/components/native/button";
import { SymbolView } from "@/components/symbol";
import { showActionSheet } from "@/lib/action-sheet";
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
  useChatLive,
  useChatRoom,
} from "@/lib/chat";
import { haptic } from "@/lib/haptics";
import { useKeyboardLift } from "@/lib/keyboard-lift";
import { discardOp, retryOp, useOutbox } from "@/lib/outbox";
import { IOS } from "@/lib/platform";
import { usePrefs } from "@/lib/prefs";
import { useRipple } from "@/lib/press";
import { useColors } from "@/lib/theme";

/**
 * A chat room: messages, bill and payment cards, the balance between you.
 * Parts in `components/chat/`: `message-bubble`, `balance-strip`,
 * `composer`, `room-title`, `room-toolbars`, `swipe-reply`.
 */
export default function ChatRoomScreen() {
  const c = useColors();
  const ripple = useRipple();
  const { key } = useLocalSearchParams<{ key: string }>();
  // A direct chat's other person (`u<id>`), whose avatar leads the title.
  const otherId = key?.startsWith("u") ? Number(key.slice(1)) : 0;
  const q = useChatRoom(key);
  const typers = useChatLive((s) => s.typing[key]);
  const ops = useOutbox((s) => s.ops);
  const [reply, setReply] = useState<Quote | null>(null);
  /** Selection mode (long press): ids of the picked messages. */
  const [picked, setPicked] = useState<number[]>([]);
  const selecting = picked.length > 0;
  /** The group owner's per-member breakdown under the balance strip. */
  const [open, setOpen] = useState(false);
  /** How much of the list's bottom the floating composer covers. */
  const [dock, setDock] = useState(60);
  const swipe = usePrefs((s) => s.swipe);
  // The keyboard's height, or the home indicator's while it's down: the
  // composer sits on whichever is higher, frame by frame.
  const lift = useKeyboardLift();
  const d = q.data;
  const other = otherId
    ? d?.room.members.find((m) => m.id === otherId)
    : undefined;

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

  const startReply = (m: ShownMessage) =>
    setReply({
      id: m.id,
      who: m.mine ? "You" : (m.sender?.name ?? ""),
      text: m.kind === "text" ? m.body : (m.split?.description ?? "Payment"),
    });

  /** A message not sent yet: try again or drop it. */
  const unsent = (m: ShownMessage) => {
    const op = ops.find(
      (o) =>
        (o.kind === "chat.send" || o.kind === "chat.file") && o.tempId === m.id,
    );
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
  /** Their page: history, and how their new bills are handled. */
  const openPerson = async () => {
    if (!d) return;
    try {
      const id =
        d.balance.myPersonId ?? (await ensurePerson(`u${d.balance.other.id}`));
      router.push(`/person/${id}`);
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
  const title = (
    <RoomTitle
      d={d}
      other={other}
      typing={typing.length > 0}
      // The owner of a group has no single person behind the title.
      onPress={d && !groupOwner ? () => void openPerson() : undefined}
    />
  );

  const render = ({ item: m }: { item: ShownMessage }) => {
    const on = picked.includes(m.id);
    const content = (
      <MessageBubble m={m} d={d} selecting={selecting} onHold={() => hold(m)} />
    );
    return (
      <SwipeReply
        enabled={swipe && !selecting && m.id > 0 && !m.deleted}
        onReply={() => startReply(m)}
      >
        <Pressable
          android_ripple={ripple}
          onLongPress={() => hold(m)}
          onPress={() => tap(m)}
          delayLongPress={350}
          // One element for VoiceOver, unless it's a card with its own buttons.
          accessible={
            selecting || (m.kind !== "split" && m.kind !== "settlement")
          }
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
      <RoomToolbars
        d={d}
        messages={q.messages}
        picked={picked}
        chosen={chosen}
        onReply={startReply}
        onDelete={removeChosen}
        done={done}
        onPerson={() => void openPerson()}
      />
      <Stack.Screen
        options={{
          // UIKit always centres a title, so on iPhone it is a left bar item
          // next to the back button; Android's own title is already there.
          title: IOS ? "" : (d?.room.title ?? ""),
          headerBackVisible: !selecting,
          gestureEnabled: !selecting,
          unstable_headerLeftItems: () => [
            selecting
              ? {
                  type: "custom",
                  element: (
                    <NativeButton
                      variant="plain"
                      label="Cancel"
                      onPress={done}
                    />
                  ),
                }
              : {
                  // In its own glass capsule, like the back button's circle.
                  type: "custom",
                  element: title,
                },
          ],
          headerLeft:
            selecting && !IOS
              ? () => (
                  <NativeButton variant="plain" label="Cancel" onPress={done} />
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
            : IOS
              ? ""
              : () => title,
        }}
      />
      {/* Follows the keyboard frame by frame (and always lets go when it
          hides, unlike KeyboardAvoidingView under a sheet). The padding
          shrinks the inner view, which is what the floating composer is
          placed in: an absolute child ignores its parent's padding, so on
          the outer view it stayed under the keyboard. */}
      <Animated.View style={[{ flex: 1, backgroundColor: c.background }, lift]}>
        <View style={{ flex: 1 }}>
          {d ? (
            <BalanceStrip
              d={d}
              open={open}
              setOpen={setOpen}
              onAddBill={() => void addBill()}
              onSettle={(pid) => void settle(pid)}
            />
          ) : null}
          <FlatList
            inverted
            data={items}
            keyExtractor={(m) => String(m.id)}
            extraData={picked}
            renderItem={render}
            // Inverted: the top padding is the bottom, under the composer.
            contentContainerStyle={{
              padding: 12,
              paddingTop: dock + 8 + (typing.length ? 22 : 0),
              gap: 6,
            }}
            scrollIndicatorInsets={{ top: dock }}
            onEndReached={() => void fetchOlder(key).catch(() => {})}
            onEndReachedThreshold={0.3}
            ListEmptyComponent={
              // The list already turns the empty state the right way up
              // (scaleY on iOS, scale on Android); flipping it again mirrored
              // it on Android.
              <Text style={[styles.system, { color: c.muted }]}>
                {q.isPending ? "Loading…" : (q.error?.message ?? "Say hi 👋")}
              </Text>
            }
            keyboardDismissMode="interactive"
          />
          {typing.length ? (
            <Text
              style={{
                position: "absolute",
                bottom: dock + 2,
                color: c.muted,
                fontSize: 13,
                paddingHorizontal: 16,
              }}
            >
              {typing.map((n) => n.split(" ")[0]).join(", ")} typing…
            </Text>
          ) : null}
          <Composer
            roomKey={key}
            reply={reply}
            onClearReply={() => setReply(null)}
            onHeight={setDock}
          />
        </View>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  pickRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  system: { textAlign: "center", fontSize: 13, paddingVertical: 6 },
});
