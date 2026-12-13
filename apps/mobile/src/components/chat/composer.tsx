import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { useEffect, useState } from "react";
import {
  Keyboard,
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChatAttachButton } from "@/components/chat/attach-button";
import { NativeButton } from "@/components/native/button";
import { SymbolView } from "@/components/symbol";
import { type AttachSource, attachFrom } from "@/lib/attachments";
import { stopTyping, typingInput } from "@/lib/chat";
import { haptic } from "@/lib/haptics";
import { queueChat, queueChatFile } from "@/lib/outbox";
import { useColors } from "@/lib/theme";

export type Quote = { id: number; who: string; text: string };

const glass = isLiquidGlassAvailable();

/**
 * The message box, iMessage style: a "+" for a photo or file (a native menu,
 * `attach-button`), then a Liquid Glass capsule floating over the
 * bottom of the messages (they scroll under it), the reply being written
 * on top of the field, and beside the capsule its own native prominent ↑
 * circle that only lights up with something to send. Before iOS 26 and on Android the
 * capsule is a card-coloured field. It sits absolutely at the bottom of the
 * room; `onHeight` tells the room how much of the list it covers. Sends go
 * through the outbox, so they work offline.
 */
export function Composer(props: {
  roomKey: string;
  reply: Quote | null;
  onClearReply: () => void;
  onHeight: (h: number) => void;
}) {
  const c = useColors();
  const key = props.roomKey;
  const reply = props.reply;
  const insets = useSafeAreaInsets();
  const [text, setText] = useState("");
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

  const ready = !!text.trim();
  const send = () => {
    const body = text.trim();
    if (!body) return;
    haptic("tap");
    queueChat(key, body, reply?.id);
    setText("");
    props.onClearReply();
    stopTyping();
  };

  /** "+": a photo or PDF goes out as its own message (with the quote). */
  const attach = async (source: AttachSource) => {
    const uri = await attachFrom(source, { upright: false });
    if (!uri) return;
    haptic("tap");
    queueChatFile(key, uri, reply?.id);
    props.onClearReply();
  };

  const Shell = glass ? GlassView : View;
  return (
    <View
      pointerEvents="box-none"
      onLayout={(e: LayoutChangeEvent) =>
        props.onHeight(e.nativeEvent.layout.height)
      }
      style={[
        styles.dock,
        { paddingBottom: keyboard ? 8 : Math.max(insets.bottom, 8) },
      ]}
    >
      <View style={styles.row} pointerEvents="box-none">
        <ChatAttachButton onPick={(s) => void attach(s)} />
        <Shell
          {...(glass
            ? { glassEffectStyle: "regular", isInteractive: true }
            : {})}
          style={[
            styles.capsule,
            !glass && {
              backgroundColor: c.card,
              borderColor: c.separator,
              borderWidth: StyleSheet.hairlineWidth,
            },
          ]}
        >
          {reply ? (
            <View style={styles.replyBar}>
              <View style={[styles.quote, { borderLeftColor: c.primary }]}>
                <Text
                  style={{ color: c.primary, fontSize: 12, fontWeight: "600" }}
                >
                  {reply.who}
                </Text>
                <Text
                  style={{ color: c.muted, fontSize: 13 }}
                  numberOfLines={1}
                >
                  {reply.text}
                </Text>
              </View>
              <Pressable
                onPress={props.onClearReply}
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
          <View style={styles.field}>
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
              style={[styles.input, { color: c.foreground }]}
            />
          </View>
        </Shell>
        <NativeButton
          label="Send"
          symbol="arrow.up"
          iconOnly
          size="large"
          disabled={!ready}
          onPress={send}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  row: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  capsule: { flex: 1, borderRadius: 22, overflow: "hidden" },
  replyBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 10,
  },
  quote: { flex: 1, borderLeftWidth: 3, paddingLeft: 8 },
  field: {
    flexDirection: "row",
    alignItems: "flex-end",
    minHeight: 44,
    paddingHorizontal: 16,
  },
  input: {
    flex: 1,
    paddingTop: 11,
    paddingBottom: 11,
    fontSize: 17,
    maxHeight: 140,
  },
});
