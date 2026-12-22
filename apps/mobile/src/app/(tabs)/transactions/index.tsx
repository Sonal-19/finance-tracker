import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { AddFab } from "@/components/add-fab";
import { MeToolbar } from "@/components/avatar";
import { EmptyAction } from "@/components/empty-action";
import { OwlLoader } from "@/components/owl";
import { PullRefresh } from "@/components/pull-refresh";
import { SymbolView } from "@/components/symbol";
import { TxnList } from "@/components/txns/txn-list";
import { TxnsHeader, TxnsToolbar } from "@/components/txns/txns-header";
import { useTxnPeriod } from "@/components/txns/use-txn-period";
import { formatAmount } from "@/lib/format";
import { dayLabel } from "@/lib/periods";
import { ANDROID } from "@/lib/platform";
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
  const { today, list, summary, sections, dayTotals, filtered, title } = v;
  const header = <TxnsHeader v={v} />;

  return (
    <>
      <MeToolbar />
      <TxnsToolbar v={v} />
      {/* First view of the screen, so the nav bar tracks its scrolling. */}
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.background }}
        // iPhone, one item: every day in one native list (`TxnList`), so only
        // one row is ever swiped open, like Notes. Android, one per day: a
        // swiped row springs back, and far-off days aren't drawn.
        data={
          ANDROID ? sections.map((s) => [s]) : sections.length ? [sections] : []
        }
        keyExtractor={(days) => (ANDROID ? days[0]!.date : "days")}
        renderItem={({ item }) => (
          <TxnList
            groups={item.map((section) => ({
              key: section.date,
              header: (
                <DayHeader
                  label={dayLabel(section.date, today)}
                  totals={dayTotals[section.date]}
                />
              ),
              txns: section.data,
            }))}
          />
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
            }}
          />
        }
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.content}
      />
      <AddFab />
    </>
  );
}

/** A day's heading over its rows: the day and its net. */
function DayHeader(p: {
  label: string;
  totals?: { income: number; expense: number };
}) {
  const c = useColors();
  const net = p.totals ? p.totals.income - p.totals.expense : null;
  return (
    <View style={styles.dayHead}>
      <Text style={[styles.dayLabel, { color: c.muted }]}>
        {p.label.toUpperCase()}
      </Text>
      {net !== null ? (
        <Text
          style={[styles.dayTotal, { color: net >= 0 ? c.income : c.muted }]}
        >
          {net >= 0 ? "+" : "−"}
          {formatAmount(Math.abs(net))}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingBottom: 170 },
  dayHead: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    paddingHorizontal: 20,
    paddingBottom: 6,
  },
  dayLabel: { fontSize: 12, fontWeight: "600", letterSpacing: 0.3 },
  dayTotal: { fontSize: 13, fontWeight: "600", fontVariant: ["tabular-nums"] },
  empty: { alignItems: "center", padding: 40, gap: 8 },
  emptyTitle: { fontSize: 17, fontWeight: "600" },
  emptyText: { fontSize: 14, textAlign: "center" },
});
