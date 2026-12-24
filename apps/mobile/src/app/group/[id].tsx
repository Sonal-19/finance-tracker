import { router, Stack, useLocalSearchParams } from "expo-router";
import { Alert, ScrollView } from "react-native";

import { EmptyAction } from "@/components/empty-action";
import { groupMorph, personMorph } from "@/components/morph";
import { ActionButton } from "@/components/native/action-button";
import { usePageScroll } from "@/components/page-title";
import { PullRefresh } from "@/components/pull-refresh";
import { SplitHero } from "@/components/split/split-hero";
import {
  Empty,
  EntityIcon,
  ListRow,
  RowCard,
  SectionLabel,
  ui,
} from "@/components/ui";
import { showActionSheet } from "@/lib/action-sheet";
import { formatAmount, formatAmountShort, formatDay } from "@/lib/format";
import { IOS } from "@/lib/platform";
import { balanceText, usePeople, useSplitGroup } from "@/lib/split";
import { useColors } from "@/lib/theme";

/** A split group, laid out like a person: what it cost, actions, each
 * member's balance with you, its bills. */
export default function GroupScreen() {
  const page = usePageScroll();
  const c = useColors();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const q = useSplitGroup(id);
  const d = q.data;
  const people = usePeople().data;

  /** Payments are with one person: ask who, unless only one is left. */
  const settle = () => {
    const due = (d?.members ?? []).filter((m) => Math.abs(m.balance.net) >= 1);
    const open = (personId: number) =>
      router.push(`/settle?personId=${personId}&groupId=${id}`);
    if (!due.length)
      return Alert.alert("All settled up", "Nobody here owes anything.");
    if (due.length === 1) return open(due[0]!.id);
    showActionSheet(
      {
        title: "Settle up with",
        options: [
          ...due.map((m) => `${m.name} · ${balanceText(m.balance.net)}`),
          "Cancel",
        ],
        cancelButtonIndex: due.length,
      },
      (i) => {
        const m = due[i];
        if (m) open(m.id);
      },
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: IOS ? "" : (d?.group.name ?? "") }} />
      <ScrollView
        {...page.scroll}
        style={{ backgroundColor: c.background }}
        contentContainerStyle={[ui.screen, page.padTop]}
        refreshControl={<PullRefresh onRefresh={() => void q.refetch()} />}
      >
        {!d ? <Empty>{q.error?.message ?? "Loading…"}</Empty> : null}
        {d ? (
          <>
            <SplitHero
              lead={
                <EntityIcon
                  icon={d.group.icon}
                  color={d.group.color}
                  size={60}
                />
              }
              leadMorph={groupMorph(id, "icon")}
              title={d.group.name}
              titleMorph={groupMorph(id, "name")}
              meta={`You + ${d.members.length} ${d.members.length === 1 ? "person" : "people"}`}
              amountLabel="Group spent"
              amount={formatAmount(d.totalSpent)}
              foot={`Your share ${formatAmount(d.myTotalShare)} · You paid ${formatAmount(d.paidByMe)}`}
            >
              <ActionButton
                stacked
                label="Add bill"
                symbol="plus.circle.fill"
                color={c.primary}
                onPress={() => router.push(`/bill?groupId=${id}`)}
              />
              <ActionButton
                stacked
                label="Settle up"
                symbol="checkmark.circle.fill"
                color={c.primary}
                onPress={settle}
              />
              <ActionButton
                stacked
                label="Chat"
                symbol="bubble.left.and.bubble.right.fill"
                color={c.primary}
                onPress={() => router.push(`/chat/g${id}`)}
              />
            </SplitHero>
            <SectionLabel>MEMBERS</SectionLabel>
            <RowCard>
              {d.members.map((m, i) => {
                const net = m.balance.net;
                const who = people?.find((p) => p.id === m.id);
                return (
                  <ListRow
                    key={m.id}
                    first={i === 0}
                    lead={{
                      person: m.name,
                      linked: !!who?.linkedUserId,
                      face: who?.avatar,
                      userId: who?.linkedUserId,
                    }}
                    leadMorph={personMorph(m.id, "avatar")}
                    title={m.name}
                    titleMorph={personMorph(m.id, "name")}
                    // Their whole balance with the user, not this group's.
                    subtitle={
                      Math.abs(net) < 1
                        ? "Settled up"
                        : net > 0
                          ? "Owes you overall"
                          : "You owe overall"
                    }
                    value={
                      Math.abs(net) < 1
                        ? null
                        : {
                            text: formatAmount(Math.abs(net)),
                            color: net > 0 ? c.income : c.expense,
                          }
                    }
                    valueMorph={personMorph(m.id, "balance")}
                    href
                    zoomHref={`/person/${m.id}`}
                  />
                );
              })}
            </RowCard>
            <SectionLabel>BILLS</SectionLabel>
            {d.splits.length ? (
              <RowCard>
                {d.splits.map((s, i) => (
                  <ListRow
                    key={s.id}
                    first={i === 0}
                    symbol="receipt.fill"
                    title={s.description}
                    subtitle={`${formatDay(s.date)} · ${s.paidBy ? `${s.paidBy.name.split(" ")[0]} paid` : "You paid"} · share ${formatAmountShort(s.myShare)}`}
                    value={{ text: formatAmount(s.total) }}
                    zoomHref={`/bill?id=${s.id}`}
                  />
                ))}
              </RowCard>
            ) : (
              <>
                <Empty>No bills in this group yet.</Empty>
                <EmptyAction label="Add a bill" href={`/bill?groupId=${id}`} />
              </>
            )}
          </>
        ) : null}
      </ScrollView>
    </>
  );
}
