import {
  ActivityIndicator,
  SectionList,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AddFab } from "@/components/add-fab";
import { EmptyAction } from "@/components/empty-action";
import { OwlLoader } from "@/components/owl";
import { PullRefresh } from "@/components/pull-refresh";
import { SymbolView } from "@/components/symbol";
import { TransactionRow } from "@/components/transaction-row";
import { TxnsHeader } from "@/components/txns/txns-header";
import { useTxnPeriod } from "@/components/txns/use-txn-period";
import { formatAmount } from "@/lib/format";
import { dayLabel } from "@/lib/periods";
import { useColors } from "@/lib/theme";

/**
 * Transactions: one period at a time (day / week / month / year / all, like
 * the web's page), picked with the segmented control and moved through on
 * the tick dial. On top, the Health-style headline (what was spent, against
 * the period before) over a bar chart you can scrub; then figures, where
 * the money went (tap to filter), a calendar tinted by each day's spending,
 * and the list grouped by day. Search and Show (expenses / income) are in
 * the header. Works offline and without an account. State:
 * `components/txns/use-txn-period.ts`; header: `txns-header.tsx`.
 */
export default function TransactionsScreen() {
  const c = useColors();
  const v = useTxnPeriod();
  const {
    today,
    list,
    summary,
    calSummary,
    sections,
    dayTotals,
    filtered,
    title,
  } = v;
  const header = <TxnsHeader v={v} />;

  return (
    <View style={styles.flex}>
      <SafeAreaView
        edges={["top"]}
        style={[styles.flex, { backgroundColor: c.background }]}
      >
        <SectionList
          sections={sections}
          keyExtractor={(t) => String(t.id)}
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section }) => {
            const t = dayTotals[section.date];
            const net = t ? t.income - t.expense : null;
            return (
              <View style={styles.dayHead}>
                <Text style={[styles.dayLabel, { color: c.muted }]}>
                  {dayLabel(section.date, today).toUpperCase()}
                </Text>
                {net !== null ? (
                  <Text
                    style={[
                      styles.dayTotal,
                      { color: net >= 0 ? c.income : c.muted },
                    ]}
                  >
                    {net >= 0 ? "+" : "−"}
                    {formatAmount(Math.abs(net))}
                  </Text>
                ) : null}
              </View>
            );
          }}
          renderItem={({ item, index, section }) => (
            <View
              style={[
                styles.cell,
                index === 0 && styles.first,
                index === section.data.length - 1 && styles.last,
              ]}
            >
              <TransactionRow txn={item} />
              {index < section.data.length - 1 ? (
                <View
                  style={[styles.separator, { backgroundColor: c.border }]}
                />
              ) : null}
            </View>
          )}
          ListHeaderComponent={header}
          ListEmptyComponent={
            list.isPending ? (
              <OwlLoader style={{ margin: 32 }} />
            ) : (
              <View style={styles.empty}>
                <SymbolView name="tray" size={34} tintColor={c.muted} />
                <Text style={[styles.emptyTitle, { color: c.foreground }]}>
                  {filtered ? "Nothing matches" : "No entries"}
                </Text>
                <Text style={[styles.emptyText, { color: c.muted }]}>
                  {list.error && !list.data
                    ? list.error.message
                    : filtered
                      ? "Try another search or clear the filters."
                      : `Nothing added for ${title.toLowerCase()}.`}
                </Text>
                {filtered ? (
                  <EmptyAction
                    label="Clear filters"
                    icon="xmark"
                    onPress={v.clearFilters}
                  />
                ) : list.error ? null : (
                  <EmptyAction label="Add expense" href="/add?type=debit" />
                )}
              </View>
            )
          }
          ListFooterComponent={
            list.isFetchingNextPage ? (
              <ActivityIndicator style={{ padding: 16 }} />
            ) : undefined
          }
          onEndReached={() => {
            if (list.hasNextPage && !list.isFetchingNextPage)
              void list.fetchNextPage();
          }}
          onEndReachedThreshold={0.6}
          refreshControl={
            <PullRefresh
              onRefresh={() => {
                void list.refetch();
                void summary.refetch();
                void calSummary.refetch();
              }}
            />
          }
          keyboardDismissMode="on-drag"
          contentContainerStyle={styles.content}
        />
      </SafeAreaView>
      <AddFab />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingBottom: 170 },
  dayHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 6,
  },
  dayLabel: { fontSize: 12, fontWeight: "600", letterSpacing: 0.3 },
  dayTotal: { fontSize: 13, fontWeight: "600", fontVariant: ["tabular-nums"] },
  cell: { marginHorizontal: 16, overflow: "hidden" },
  first: { borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  last: { borderBottomLeftRadius: 18, borderBottomRightRadius: 18 },
  separator: {
    position: "absolute",
    bottom: 0,
    left: 68,
    right: 0,
    height: StyleSheet.hairlineWidth,
  },
  empty: { alignItems: "center", padding: 40, gap: 8 },
  emptyTitle: { fontSize: 17, fontWeight: "600" },
  emptyText: { fontSize: 14, textAlign: "center" },
});
