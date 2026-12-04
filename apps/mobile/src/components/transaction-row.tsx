import { StyleSheet, Text, View } from "react-native";
import { formatDay, formatSignedAmount } from "@/lib/format";
import type { Txn } from "@/lib/queries";
import { useColors } from "@/lib/theme";

export function TransactionRow({ txn }: { txn: Txn }) {
  const c = useColors();
  const credit = txn.type === "credit";
  return (
    <View style={[styles.row, { backgroundColor: c.card }]}>
      <View
        style={[
          styles.icon,
          { backgroundColor: txn.category.color ?? c.border },
        ]}
      >
        <Text style={styles.iconText}>
          {txn.category.name.slice(0, 1).toUpperCase()}
        </Text>
      </View>
      <View style={styles.middle}>
        <Text style={[styles.title, { color: c.foreground }]} numberOfLines={1}>
          {txn.note || txn.category.name}
        </Text>
        <Text style={[styles.meta, { color: c.muted }]} numberOfLines={1}>
          {formatDay(txn.date)} · {txn.category.name} · {txn.account.name}
        </Text>
      </View>
      <Text
        style={[styles.amount, { color: credit ? c.income : c.expense }]}
        numberOfLines={1}
      >
        {formatSignedAmount(txn.amount, txn.type)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  iconText: { color: "#fff", fontWeight: "700", fontSize: 17 },
  middle: { flex: 1, gap: 2 },
  title: { fontSize: 16, fontWeight: "600" },
  meta: { fontSize: 13 },
  amount: { fontSize: 16, fontWeight: "600", fontVariant: ["tabular-nums"] },
});
