import { router, Stack } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { AccountNeeded } from "@/components/account-needed";
import { AddFab } from "@/components/add-fab";
import { MeToolbar } from "@/components/avatar";
import { groupMorph, personMorph } from "@/components/morph";
import { NativeButton } from "@/components/native/button";
import { PullRefresh } from "@/components/pull-refresh";
import { NeedsYou } from "@/components/split/needs-you";
import { SyncBanner } from "@/components/sync-banner";
import { Empty, ListRow, RowCard, SectionLabel } from "@/components/ui";
import { formatAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useMe } from "@/lib/queries";
import { useIsGuest } from "@/lib/session";
import {
  balanceText,
  chatKeyFor,
  sendReminder,
  usePeople,
  useSplitGroups,
  useSplitSummary,
} from "@/lib/split";
import { useColors } from "@/lib/theme";
import { useToolbarIcon } from "@/lib/toolbar-icons";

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
  const owed = people.data
    ? list.reduce((s, p) => s + Math.max(0, p.balance.net), 0)
    : (summary.data?.owedToYou ?? 0);
  const owe = people.data
    ? list.reduce((s, p) => s + Math.max(0, -p.balance.net), 0)
    : (summary.data?.youOwe ?? 0);
  const net = owed - owe;

  const tb_addPerson = useToolbarIcon("person.badge.plus");
  const refresh = () =>
    Promise.all([people.refetch(), groups.refetch(), summary.refetch()]);

  return (
    <>
      <MeToolbar />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon={tb_addPerson}
          tintColor={c.primary}
          accessibilityLabel="Add a person"
          onPress={() => {
            haptic("tap");
            router.push("/person/new");
          }}
        />
      </Stack.Toolbar>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.background }}
        contentContainerStyle={styles.content}
        refreshControl={<PullRefresh onRefresh={refresh} />}
      >
        {/* Like the transaction screen: the figure up top, the details in a
            grouped card, then the native button for the main action. */}
        <View style={styles.hero}>
          <Text style={[styles.heroLabel, { color: c.muted }]}>
            {Math.abs(net) < 1
              ? "Overall"
              : net > 0
                ? "Overall, you're owed"
                : "Overall, you owe"}
          </Text>
          <Text
            adjustsFontSizeToFit
            numberOfLines={1}
            style={[
              styles.heroAmount,
              {
                color:
                  Math.abs(net) < 1
                    ? c.foreground
                    : net > 0
                      ? c.income
                      : c.expense,
              },
            ]}
          >
            {Math.abs(net) < 1 ? "All settled" : formatAmount(Math.abs(net))}
          </Text>
        </View>
        <RowCard>
          <ListRow
            first
            symbol="arrow.down.circle.fill"
            title="Owed to you"
            value={{ text: formatAmount(owed), color: c.income }}
          />
          <ListRow
            symbol="arrow.up.circle.fill"
            title="You owe"
            value={{ text: formatAmount(owe), color: c.expense }}
          />
        </RowCard>
        <NativeButton
          label="Add a bill"
          symbol="plus"
          wide
          onPress={() => router.push("/bill")}
        />

        <SyncBanner />
        <NeedsYou />

        <SectionLabel>PEOPLE</SectionLabel>
        {list.length ? (
          <RowCard>
            {list.map((p, i) => {
              const key = chatKeyFor(p);
              return (
                <ListRow
                  key={p.id}
                  first={i === 0}
                  lead={{
                    person: p.name,
                    linked: !!p.linkedUserId,
                    face: p.avatar,
                    userId: p.linkedUserId,
                  }}
                  leadMorph={personMorph(p.id, "avatar")}
                  title={p.name}
                  titleMorph={personMorph(p.id, "name")}
                  subtitle={p.username ? `@${p.username}` : null}
                  value={
                    Math.abs(p.balance.net) < 1
                      ? { text: "Settled", quiet: true }
                      : {
                          text: `${p.balance.net > 0 ? "+" : "−"}${formatAmount(Math.abs(p.balance.net))}`,
                          color: p.balance.net > 0 ? c.income : c.expense,
                        }
                  }
                  valueMorph={personMorph(p.id, "balance")}
                  zoomHref={`/person/${p.id}`}
                  preview
                  menuTitle={`${p.name} · ${balanceText(p.balance.net)}`}
                  menu={[
                    {
                      title: "Add bill",
                      icon: "plus",
                      onPress: () => router.push(`/bill?personId=${p.id}`),
                    },
                    {
                      title: "Settle up",
                      icon: "indianrupeesign.circle",
                      onPress: () => router.push(`/settle?personId=${p.id}`),
                    },
                    p.balance.net >= 1 && {
                      title: "Remind",
                      icon: "bell",
                      onPress: () =>
                        void sendReminder(
                          p,
                          p.balance.net,
                          me.data?.name ?? "",
                        ),
                    },
                    !!key && {
                      title: "Chat",
                      icon: "bubble.left.and.bubble.right",
                      onPress: () => router.push(`/chat/${key}`),
                    },
                    {
                      title: "Edit",
                      icon: "pencil",
                      onPress: () => router.push(`/person/new?id=${p.id}`),
                    },
                  ]}
                />
              );
            })}
          </RowCard>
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
            <RowCard>
              {groups.data.map((g, i) => (
                <ListRow
                  key={g.id}
                  first={i === 0}
                  lead={{ icon: g.icon, color: g.color }}
                  leadMorph={groupMorph(g.id, "icon")}
                  title={g.name}
                  titleMorph={groupMorph(g.id, "name")}
                  subtitle={`${g.members.length} ${g.members.length === 1 ? "person" : "people"} · ${formatAmount(g.totalSpent)} spent`}
                  href
                  zoomHref={`/group/${g.id}`}
                  preview
                  menu={[
                    {
                      title: "Add bill",
                      icon: "plus",
                      onPress: () => router.push(`/bill?groupId=${g.id}`),
                    },
                    {
                      title: "Chat",
                      icon: "bubble.left.and.bubble.right",
                      onPress: () => router.push(`/chat/g${g.id}`),
                    },
                  ]}
                />
              ))}
            </RowCard>
          </>
        ) : null}
        <Text style={[styles.hint, { color: c.muted }]}>
          Touch and hold a person to settle up, remind or chat.
        </Text>
      </ScrollView>
      <AddFab />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 16, gap: 10, paddingBottom: 140 },
  hero: { alignItems: "center", gap: 2, paddingTop: 4, paddingBottom: 6 },
  heroLabel: { fontSize: 15, fontWeight: "500" },
  heroAmount: {
    fontSize: 40,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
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
