import { changeLines } from "$/lib/utils/bill-changes";
import { withAlpha } from "$/lib/utils/theme";
import type { SFSymbol } from "expo-symbols";
import { StyleSheet, Text, View } from "react-native";

import { BillActions } from "@/components/chat/bill-actions";
import { NativeButton } from "@/components/native/button";
import { Note, paymentStatusText } from "@/components/split/note";
import { SymbolView } from "@/components/symbol";
import type { ShownMessage } from "@/lib/chat";
import { formatAmount, formatDay } from "@/lib/format";
import { useAnswerSettlement } from "@/lib/split-answers";
import { useColors } from "@/lib/theme";

/** A bill card: what it was, who paid, everyone's share, what it means for
 * you, and what you can do about it. An edit's card lists what changed. */
export function SplitCard({ m, meId }: { m: ShownMessage; meId?: number }) {
  const c = useColors();
  const s = m.split;
  const meta = m.meta ?? {};
  const who = m.mine ? "You" : (m.sender?.name ?? "Someone");
  if (!s || meta.action === "deleted")
    return (
      <Text style={[styles.system, { color: c.muted }]}>
        {meta.action === "deleted"
          ? `${who} deleted a bill: `
          : "No longer shared: "}
        {meta.description ?? ""} {meta.total ? formatAmount(meta.total) : ""}
      </Text>
    );
  const card = [
    styles.card,
    { backgroundColor: c.card, borderColor: c.border },
  ];
  if (meta.action === "updated")
    return (
      <View style={card}>
        <Text style={{ color: c.muted, fontSize: 13 }}>
          {who} changed a bill
        </Text>
        <CardHead
          symbol="pencil"
          title={meta.description ?? s.description}
          total={meta.total ?? s.total}
        />
        {changeLines(meta.changes ?? [], {
          meId,
          amount: formatAmount,
          day: formatDay,
        }).map((l) => (
          <View key={l.key} style={{ gap: 1 }}>
            <Text style={{ color: c.muted, fontSize: 12 }}>{l.label}</Text>
            <Text style={[styles.tabular, { color: c.foreground }]}>
              {l.from !== null ? (
                <Text
                  style={{ color: c.muted, textDecorationLine: "line-through" }}
                >
                  {l.from}
                </Text>
              ) : null}
              {l.from !== null && l.to !== null ? " → " : ""}
              {l.to !== null ? <Text style={styles.bold}>{l.to}</Text> : null}
            </Text>
          </View>
        ))}
        <BillActions s={s} />
      </View>
    );
  const effect = s.myEffect;
  const later = s.awaiting?.length ? " once agreed" : "";
  return (
    <View style={card}>
      <CardHead symbol="receipt.fill" title={s.description} total={s.total} />
      <Text style={{ color: c.muted, fontSize: 13 }}>
        {formatDay(s.date)} ·{" "}
        {s.paidBy.isMe ? "You paid" : `${s.paidBy.name} paid`}
      </Text>
      {s.shares.map((x, i) => (
        <View key={i} style={styles.shareRow}>
          <Text style={{ color: c.foreground, fontSize: 14 }}>
            {x.isMe ? "You" : x.name}
          </Text>
          <Text style={[styles.tabular, { color: c.muted }]}>
            {x.percent != null ? `${+x.percent.toFixed(2)}% · ` : ""}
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
            ? `You get back ${formatAmount(effect)}${later}`
            : `You owe ${formatAmount(-effect)}${later}`}
        </Text>
      ) : null}
      <BillActions s={s} />
    </View>
  );
}

function CardHead(props: {
  symbol: SFSymbol;
  title: string;
  total: number;
  color?: string;
  struck?: boolean;
}) {
  const c = useColors();
  return (
    <View style={styles.cardTop}>
      <SymbolView
        name={props.symbol}
        size={18}
        tintColor={props.color ?? c.primary}
      />
      <Text style={[styles.cardTitle, { color: c.foreground }]}>
        {props.title}
      </Text>
      <Text
        style={[
          styles.cardTotal,
          {
            color: c.foreground,
            textDecorationLine: props.struck ? "line-through" : "none",
          },
        ]}
      >
        {formatAmount(props.total)}
      </Text>
    </View>
  );
}

/** A payment. "I've paid" waits on it for the other person, who confirms it
 * right here. */
export function PaymentCard({ m, meId }: { m: ShownMessage; meId?: number }) {
  const c = useColors();
  const answer = useAnswerSettlement();
  const { from, to, amount = 0, removed, status } = m.meta ?? {};
  const st = m.settlement;
  const isMe = (x: typeof from) => x?.userId != null && x.userId === meId;
  const waits = paymentStatusText(
    status,
    isMe(to) ? "you" : (to?.name ?? "them"),
  );
  return (
    <View
      style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}
    >
      <CardHead
        symbol="indianrupeesign.circle.fill"
        color={waits || removed ? c.muted : c.income}
        title={`${isMe(from) ? "You" : (from?.name ?? "Someone")} paid ${isMe(to) ? "you" : (to?.name ?? "someone")}`}
        total={amount}
        struck={removed || status === "rejected"}
      />
      {removed ? (
        <Text style={{ color: c.muted, fontSize: 13 }}>Payment removed</Text>
      ) : waits ? (
        <Note
          symbol={status === "pending" ? "hourglass" : "xmark.circle"}
          tone={status === "pending" ? "warn" : "quiet"}
        >
          {waits}
        </Note>
      ) : null}
      {st?.canConfirm && !removed ? (
        <View style={styles.buttons}>
          <NativeButton
            size="small"
            variant="glass"
            color={c.foreground}
            label="Not received"
            disabled={answer.isPending}
            onPress={() => answer.mutate({ id: st.id, answer: "reject" })}
          />
          <NativeButton
            size="small"
            label="Confirm payment"
            disabled={answer.isPending}
            onPress={() => answer.mutate({ id: st.id, answer: "confirm" })}
          />
        </View>
      ) : null}
    </View>
  );
}

/** A dispute step on a bill, centred like a system notice (web's DisputeNotice). */
export function DisputeNotice({ m }: { m: ShownMessage }) {
  const c = useColors();
  const who = m.mine ? "You" : (m.sender?.name ?? "Someone");
  const {
    step,
    description = "",
    reason,
  } = (m.meta ?? {}) as {
    step?: string;
    description?: string;
    reason?: string;
  };
  const opened = step === "opened";
  return (
    <View
      style={[
        styles.notice,
        { backgroundColor: opened ? withAlpha(c.warning, 0.12) : c.card },
      ]}
    >
      <SymbolView
        name={
          opened ? "exclamationmark.triangle.fill" : "checkmark.circle.fill"
        }
        size={14}
        tintColor={opened ? c.warning : c.income}
      />
      <Text
        style={[styles.noticeText, { color: opened ? c.foreground : c.muted }]}
      >
        <Text style={styles.bold}>{who}</Text>
        {opened
          ? ` disputed “${description}”${reason ? `: ${reason}` : ""}`
          : step === "resolved"
            ? ` resolved the dispute on “${description}”`
            : ` withdrew the dispute on “${description}”`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    alignSelf: "center",
    maxWidth: 340,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  noticeText: { fontSize: 13, flexShrink: 1 },
  bold: { fontWeight: "600" },
  system: { textAlign: "center", fontSize: 13, paddingVertical: 6 },
  card: {
    width: "88%",
    borderRadius: 16,
    padding: 12,
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  cardTitle: { flex: 1, fontSize: 16, fontWeight: "600" },
  cardTotal: { fontSize: 16, fontWeight: "700", fontVariant: ["tabular-nums"] },
  tabular: { fontSize: 14, fontVariant: ["tabular-nums"] },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  shareRow: { flexDirection: "row", justifyContent: "space-between" },
});
