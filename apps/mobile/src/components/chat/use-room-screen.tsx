import { withAlpha } from "$/lib/utils/color-math";
import {
  router,
  useFocusEffect,
  useIsPreview,
  useLocalSearchParams,
} from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Keyboard, Pressable, View } from "react-native";

import type { Quote } from "@/components/chat/composer";
import { MessageBubble } from "@/components/chat/message-bubble";
import { RoomTitle } from "@/components/chat/room-title";
import { SwipeReply } from "@/components/chat/swipe-reply";
import { SymbolView } from "@/components/symbol";
import { showActionSheet } from "@/lib/action-sheet";
import { queryClient } from "@/lib/cache";
import {
  deleteMessage,
  ensurePerson,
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
import { usePrefs } from "@/lib/prefs";
import { useRipple } from "@/lib/press";
import { useColors } from "@/lib/theme";

import { styles } from "./use-room-screen.styles";

export function useRoomScreen() {
  const c = useColors();
  const ripple = useRipple();
  const { key } = useLocalSearchParams<{ key: string }>();
  const otherId = key?.startsWith("u") ? Number(key.slice(1)) : 0;
  const q = useChatRoom(key);
  const typers = useChatLive((s) => s.typing[key]);
  const ops = useOutbox((s) => s.ops);
  const [reply, setReply] = useState<Quote | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const selecting = picked.length > 0;
  const [open, setOpen] = useState(false);
  const [dock, setDock] = useState(60);
  const swipe = usePrefs((s) => s.swipe);
  const lift = useKeyboardLift();
  const d = q.data;
  const other = otherId
    ? d?.room.members.find((m) => m.id === otherId)
    : undefined;

  const items = useMemo(() => [...q.messages].reverse(), [q.messages]);
  const newestReal = useMemo(
    () => q.messages.reduce((a, m) => (m.id > a ? m.id : a), 0),
    [q.messages],
  );
  const preview = useIsPreview();
  useEffect(() => {
    if (newestReal > 0 && !preview) markRead(key, newestReal);
  }, [key, newestReal, preview]);
  useEffect(() => () => stopTyping(), []);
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
  return {
    c,
    key,
    q,
    reply,
    setReply,
    picked,
    selecting,
    open,
    setOpen,
    dock,
    setDock,
    lift,
    d,
    items,
    startReply,
    chosen,
    done,
    removeChosen,
    settle,
    openPerson,
    addBill,
    typing,
    title,
    render,
  };
}
