import { useEffect, useState } from "react";
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SymbolView } from "@/components/symbol";
import { stopTyping, typingInput } from "@/lib/chat";
import { haptic } from "@/lib/haptics";
import { queueChat } from "@/lib/outbox";
import { useColors } from "@/lib/theme";

export type Quote = { id: number; who: string; text: string };

/** The reply being written (if any) and the message box with Send. Sends
 * go through the outbox, so they work offline. */
export function Composer(props: {
  roomKey: string;
  reply: Quote | null;
  onClearReply: () => void;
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

  const send = () => {
    const body = text.trim();
    if (!body) return;
    haptic("tap");
    queueChat(key, body, reply?.id);
    setText("");
    props.onClearReply();
    stopTyping();
  };

  return (
    <>
      {reply ? (
        <View
          style={[
            styles.replyBar,
            { backgroundColor: c.card, borderTopColor: c.border },
          ]}
        >
          <View style={[styles.quote, { flex: 1, borderLeftColor: c.primary }]}>
            <Text style={{ color: c.primary, fontSize: 12, fontWeight: "600" }}>
              {reply.who}
            </Text>
            <Text style={{ color: c.muted, fontSize: 13 }} numberOfLines={1}>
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
    </>
  );
}

const styles = StyleSheet.create({
  quote: { borderLeftWidth: 3, paddingLeft: 8, marginBottom: 4 },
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
