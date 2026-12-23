import { withAlpha } from "$/lib/utils/theme";
import { StyleSheet, Text, View } from "react-native";

import { DisputeNotice, PaymentCard, SplitCard } from "@/components/chat/cards";
import { FileBubble } from "@/components/chat/file-bubble";
import type { RoomData } from "@/components/chat/types";
import type { ShownMessage } from "@/lib/chat";
import { useMe } from "@/lib/queries";
import { useColors } from "@/lib/theme";

const clock = (at: unknown) =>
  new Date(String(at)).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

/** " · Seen" etc. under your own text messages. */
function tickOf(m: ShownMessage, d: RoomData | undefined) {
  if (!m.mine || (m.kind !== "text" && m.kind !== "attachment")) return "";
  if (m._sync === "failed") return " · Not sent";
  if (m._sync) return " · Sending";
  if (d?.seen && m.id <= d.seen) return " · Seen";
  if (d?.delivered && m.id <= d.delivered) return " · Delivered";
  return " · Sent";
}

/** One message: a text bubble (with its quote and time), a bill or payment
 * card, a dispute notice, or a system line. */
export function MessageBubble({
  m,
  d,
  selecting = false,
  onHold,
}: {
  m: ShownMessage;
  d: RoomData | undefined;
  /** Picking messages: a photo or file doesn't open. */
  selecting?: boolean;
  /** Long press on a photo or file (starts selecting). */
  onHold?: () => void;
}) {
  const c = useColors();
  const meId = useMe().data?.id;
  const tick = (x: ShownMessage) => tickOf(x, d);
  if (m.kind === "split")
    return (
      // Selecting: a tap anywhere picks the card, its buttons don't act.
      <View style={styles.cardWrap} pointerEvents={selecting ? "none" : "auto"}>
        <SplitCard m={m} meId={meId} />
      </View>
    );
  if (m.kind === "settlement")
    return (
      <View style={styles.cardWrap} pointerEvents={selecting ? "none" : "auto"}>
        <PaymentCard m={m} meId={meId} />
      </View>
    );
  if (m.kind === "dispute") return <DisputeNotice m={m} />;
  if (m.kind === "attachment" && !m.deleted)
    return (
      <FileBubble
        m={m}
        time={`${clock(m.createdAt)}${tick(m)}`}
        sender={
          !m.mine && d?.room.kind === "group" ? (m.sender?.name ?? null) : null
        }
        selecting={selecting}
        onHold={() => onHold?.()}
      />
    );
  if (m.kind !== "text" && m.kind !== "attachment")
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
}

const styles = StyleSheet.create({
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
});
