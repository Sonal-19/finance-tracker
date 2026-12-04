import { useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { TransactionRow } from "@/components/transaction-row";
import { formatAmount } from "@/lib/format";
import {
  useMe,
  useMonthSummary,
  useTotalBalance,
  useTransactions,
} from "@/lib/queries";
import { useColors } from "@/lib/theme";

export default function HomeScreen() {
  const c = useColors();
  const qc = useQueryClient();
  const me = useMe();
  const summary = useMonthSummary();
  const balance = useTotalBalance();
  const recent = useTransactions();
  const [refreshing, setRefreshing] = useState(false);

  const refresh = async () => {
    setRefreshing(true);
    await qc.invalidateQueries();
    setRefreshing(false);
  };

  const current = summary.data?.current;
  const firstName = me.data?.name.split(" ")[0];
  const latest = recent.data?.pages[0]?.items.slice(0, 8) ?? [];

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.flex, { backgroundColor: c.background }]}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} />
        }
      >
        <Text style={[styles.greeting, { color: c.foreground }]}>
          {firstName ? `Hi, ${firstName}` : "Home"}
        </Text>

        <LinearGradient
          colors={[c.hero, c.heroEnd]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          <Text style={styles.heroLabel}>Spent this month</Text>
          <Text style={styles.heroAmount}>
            {current ? formatAmount(current.expense) : "—"}
          </Text>
          <View style={styles.heroRow}>
            <View>
              <Text style={styles.heroLabel}>Income</Text>
              <Text style={styles.heroValue}>
                {current ? formatAmount(current.income) : "—"}
              </Text>
            </View>
            <View style={styles.alignEnd}>
              <Text style={styles.heroLabel}>Balance</Text>
              <Text style={styles.heroValue}>
                {balance.data ? formatAmount(balance.data.balance) : "—"}
              </Text>
            </View>
          </View>
        </LinearGradient>

        <Text style={[styles.section, { color: c.muted }]}>RECENT</Text>
        <View style={[styles.card, { borderColor: c.border }]}>
          {latest.length === 0 ? (
            <Text style={[styles.empty, { color: c.muted }]}>
              {recent.isPending ? "Loading…" : "No transactions yet"}
            </Text>
          ) : (
            latest.map((t) => <TransactionRow key={t.id} txn={t} />)
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 16, gap: 16, paddingBottom: 120 },
  greeting: { fontSize: 34, fontWeight: "700" },
  hero: { borderRadius: 24, padding: 20, gap: 8 },
  heroLabel: { color: "rgba(255,255,255,0.8)", fontSize: 14 },
  heroAmount: {
    color: "#fff",
    fontSize: 38,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  heroRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
  },
  heroValue: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  alignEnd: { alignItems: "flex-end" },
  section: { fontSize: 13, fontWeight: "600", marginTop: 8, marginLeft: 4 },
  card: {
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
  },
  empty: { padding: 20, textAlign: "center" },
});
