import { withAlpha } from "$/lib/utils/theme";
import { StyleSheet, Text, View } from "react-native";

import { SymbolView } from "@/components/symbol";
import type { ShownMessage } from "@/lib/chat";
import { formatAmount, formatDay } from "@/lib/format";
import { useColors } from "@/lib/theme";

/** A bill card: what it was, who paid, and what it means for you. */
export function SplitCard({ m }: { m: ShownMessage }) {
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

export function PaymentCard({ m }: { m: ShownMessage }) {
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
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  cardTitle: { flex: 1, fontSize: 16, fontWeight: "600" },
  cardTotal: { fontSize: 16, fontWeight: "700", fontVariant: ["tabular-nums"] },
  shareRow: { flexDirection: "row", justifyContent: "space-between" },
});
