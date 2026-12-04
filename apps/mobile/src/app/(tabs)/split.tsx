import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import {
  ActionSheetIOS,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AccountNeeded } from "@/components/account-needed";
import { SyncBanner } from "@/components/sync-banner";
import {
  Avatar,
  Card,
  Empty,
  EntityIcon,
  ListRow,
  SectionLabel,
} from "@/components/ui";
import { formatAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useMe } from "@/lib/queries";
import { useIsGuest } from "@/lib/session";
import {
  balanceText,
  chatKeyFor,
  type Person,
  sendReminder,
  usePeople,
  useSplitGroups,
  useSplitSummary,
} from "@/lib/split";
import { useColors } from "@/lib/theme";

/** Split & share: who owes whom, groups, and a quick way to add a bill. */
function SplitScreenSigned() {
  const c = useColors();
  const me = useMe();
  const people = usePeople();
  const groups = useSplitGroups();
  const summary = useSplitSummary();

  // Owed money first, then by size.
  const list = [...(people.data ?? [])].sort(
    (a, b) =>
      Math.abs(b.balance.net) - Math.abs(a.balance.net) ||
      a.name.localeCompare(b.name),
  );

  // The overlay counts queued payments; the summary refreshes after sync.
  const owed = list.reduce((s, p) => s + Math.max(0, p.balance.net), 0);
  const owe = list.reduce((s, p) => s + Math.max(0, -p.balance.net), 0);

  const menu = (p: Person) => {
    const key = chatKeyFor(p);
    const options = [
      "Add bill",
      "Settle up",
      ...(p.balance.net >= 1 ? ["Remind"] : []),
      ...(key ? ["Chat"] : []),
      "Cancel",
    ];
    haptic("medium");
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: p.name,
        message: balanceText(p.balance.net),
        options,
        cancelButtonIndex: options.length - 1,
      },
      (i) => {
        const pick = options[i];
        if (pick === "Add bill") router.push(`/bill?personId=${p.id}`);
        if (pick === "Settle up") router.push(`/settle?personId=${p.id}`);
        if (pick === "Remind")
          void sendReminder(p, p.balance.net, me.data?.name ?? "");
        if (pick === "Chat" && key) router.push(`/chat/${key}`);
      },
    );
  };

  const refreshing = people.isRefetching || groups.isRefetching;
  const refresh = () => {
    void people.refetch();
    void groups.refetch();
    void summary.refetch();
  };

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.flex, { backgroundColor: c.background }]}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} />
        }
      >
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: c.foreground }]}>
            Split & share
          </Text>
          <Pressable
            hitSlop={10}
            onPress={() => router.push("/person/new")}
            accessibilityLabel="Add a person"
          >
            <SymbolView
              name="person.badge.plus"
              size={26}
              tintColor={c.primary}
            />
          </Pressable>
        </View>

        <View style={styles.cards}>
          <View style={[styles.stat, { backgroundColor: c.card }]}>
            <Text style={[styles.statLabel, { color: c.muted }]}>
              Owed to you
            </Text>
            <Text
              adjustsFontSizeToFit
              numberOfLines={1}
              style={[styles.statValue, { color: c.income }]}
            >
              {formatAmount(people.data ? owed : summary.data?.owedToYou)}
            </Text>
          </View>
          <View style={[styles.stat, { backgroundColor: c.card }]}>
            <Text style={[styles.statLabel, { color: c.muted }]}>You owe</Text>
            <Text
              adjustsFontSizeToFit
              numberOfLines={1}
              style={[styles.statValue, { color: c.expense }]}
            >
              {formatAmount(people.data ? owe : summary.data?.youOwe)}
            </Text>
          </View>
        </View>

        <Pressable
          onPress={() => {
            haptic("medium");
            router.push("/bill");
          }}
          style={({ pressed }) => [
            styles.addBill,
            { backgroundColor: c.primary, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <SymbolView name="plus" size={18} tintColor="#fff" />
          <Text style={styles.addBillText}>Add a bill</Text>
        </Pressable>

        <SyncBanner />

        <SectionLabel>PEOPLE</SectionLabel>
        {list.length ? (
          <Card>
            {list.map((p, i) => (
              <ListRow
                key={p.id}
                first={i === 0}
                left={<Avatar name={p.name} linked={!!p.linkedUserId} />}
                title={p.name}
                subtitle={p.username ? `@${p.username}` : null}
                right={
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: "600",
                      color:
                        Math.abs(p.balance.net) < 1
                          ? c.muted
                          : p.balance.net > 0
                            ? c.income
                            : c.expense,
                    }}
                  >
                    {Math.abs(p.balance.net) < 1
                      ? "Settled"
                      : `${p.balance.net > 0 ? "+" : "−"}${formatAmount(Math.abs(p.balance.net))}`}
                  </Text>
                }
                onPress={() => router.push(`/person/${p.id}`)}
                onLongPress={() => menu(p)}
              />
            ))}
          </Card>
        ) : (
          <Empty>
            {people.isPending
              ? "Loading…"
              : (people.error?.message ??
                "Add the people you split bills with. Tag friends on SpentOwl by @username so they see the bills too.")}
          </Empty>
        )}

        {groups.data?.length ? (
          <>
            <SectionLabel>GROUPS</SectionLabel>
            <Card>
              {groups.data.map((g, i) => (
                <ListRow
                  key={g.id}
                  first={i === 0}
                  left={<EntityIcon icon={g.icon} color={g.color} />}
                  title={g.name}
                  subtitle={`${g.members.length} ${g.members.length === 1 ? "person" : "people"} · ${formatAmount(g.totalSpent)} spent`}
                  href
                  onPress={() => router.push(`/group/${g.id}`)}
                />
              ))}
            </Card>
          </>
        ) : null}
        <Text style={[styles.hint, { color: c.muted }]}>
          Touch and hold a person to settle up, remind or chat.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 16, gap: 10, paddingBottom: 140 },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  title: { fontSize: 34, fontWeight: "700" },
  cards: { flexDirection: "row", gap: 10 },
  stat: { flex: 1, borderRadius: 16, padding: 14, gap: 4 },
  statLabel: { fontSize: 13, fontWeight: "600" },
  statValue: { fontSize: 22, fontWeight: "700", fontVariant: ["tabular-nums"] },
  addBill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 14,
    paddingVertical: 14,
  },
  addBillText: { color: "#fff", fontSize: 17, fontWeight: "700" },
  hint: { fontSize: 13, textAlign: "center", marginTop: 4 },
});

/** Account-free mode can't share with anyone: explain and offer sign-up. */
export default function SplitScreen() {
  if (useIsGuest())
    return (
      <AccountNeeded
        symbol="person.2.fill"
        title="Split & share"
        body="Split bills with friends, see who owes whom and settle up. It needs a free account so the people you split with see it too."
        points={[
          "Split equally, by amount, percent or shares",
          "Groups for trips and flatmates",
          "Tag friends by @username",
          "Settle up with a UPI QR",
        ]}
      />
    );
  return <SplitScreenSigned />;
}
