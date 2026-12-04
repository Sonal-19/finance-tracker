import { FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AddFab } from "@/components/add-fab";
import { SyncBanner } from "@/components/sync-banner";
import { TransactionRow } from "@/components/transaction-row";
import { useTransactions } from "@/lib/queries";
import { useColors } from "@/lib/theme";

export default function TransactionsScreen() {
  const c = useColors();
  const q = useTransactions();
  const items = q.data?.pages.flatMap((p) => p?.items ?? []) ?? [];

  return (
    <View style={styles.flex}>
      <SafeAreaView
        edges={["top"]}
        style={[styles.flex, { backgroundColor: c.background }]}
      >
        <FlatList
          data={items}
          keyExtractor={(t) => String(t.id)}
          renderItem={({ item }) => <TransactionRow txn={item} />}
          ItemSeparatorComponent={() => (
            <View style={[styles.separator, { backgroundColor: c.border }]} />
          )}
          ListHeaderComponent={
            <View>
              <Text style={[styles.title, { color: c.foreground }]}>
                Transactions
              </Text>
              <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
                <SyncBanner />
              </View>
            </View>
          }
          ListEmptyComponent={
            <Text style={[styles.empty, { color: c.muted }]}>
              {q.isPending ? "Loading…" : (q.error?.message ?? "Nothing here")}
            </Text>
          }
          onEndReached={() => {
            if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage();
          }}
          onEndReachedThreshold={0.5}
          refreshControl={
            <RefreshControl
              refreshing={q.isRefetching && !q.isFetchingNextPage}
              onRefresh={() => void q.refetch()}
            />
          }
          contentContainerStyle={styles.content}
        />
      </SafeAreaView>
      <AddFab />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingBottom: 160 },
  title: { fontSize: 34, fontWeight: "700", padding: 16 },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 68 },
  empty: { padding: 32, textAlign: "center" },
});
