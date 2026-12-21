import { router, Stack, useLocalSearchParams } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { EmptyAction } from "@/components/empty-action";
import { groupMorph, Morph, personMorph } from "@/components/morph";
import { PageTitle, usePageScroll } from "@/components/page-title";
import { PersonAvatar } from "@/components/person-avatar";
import { PullRefresh } from "@/components/pull-refresh";
import {
  Card,
  Empty,
  EntityIcon,
  ListRow,
  SectionLabel,
  ui,
} from "@/components/ui";
import { formatAmount, formatDay } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { IOS } from "@/lib/platform";
import { balanceText, useSplitGroup } from "@/lib/split";
import { useColors } from "@/lib/theme";
import { useToolbarIcon } from "@/lib/toolbar-icons";

/** A split group: what it cost, each member's balance with you, its bills. */
export default function GroupScreen() {
  const page = usePageScroll();
  const c = useColors();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const q = useSplitGroup(id);
  const d = q.data;
  const tb_add = useToolbarIcon("plus");

  return (
    <>
      <Stack.Screen options={{ title: IOS ? "" : (d?.group.name ?? "") }} />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon={tb_add}
          accessibilityLabel="Add bill"
          onPress={() => {
            haptic("tap");
            router.push(`/bill?groupId=${id}`);
          }}
        />
      </Stack.Toolbar>
      <ScrollView
        {...page.scroll}
        style={{ backgroundColor: c.background }}
        contentContainerStyle={[ui.screen, page.padTop]}
        refreshControl={<PullRefresh onRefresh={() => void q.refetch()} />}
      >
        <PageTitle title={d?.group.name ?? ""} morph={groupMorph(id, "name")} />
        {!d ? <Empty>{q.error?.message ?? "Loading…"}</Empty> : null}
        {d ? (
          <>
            <View style={styles.hero}>
              <Morph id={groupMorph(id, "icon")}>
                <EntityIcon
                  icon={d.group.icon}
                  color={d.group.color}
                  size={56}
                />
              </Morph>
              <Text style={{ color: c.muted, fontSize: 15 }}>
                {formatAmount(d.totalSpent)} spent · your share{" "}
                {formatAmount(d.myTotalShare)}
              </Text>
            </View>
            <SectionLabel>MEMBERS</SectionLabel>
            <Card>
              {d.members.map((m, i) => (
                <ListRow
                  key={m.id}
                  first={i === 0}
                  left={
                    <Morph id={personMorph(m.id, "avatar")}>
                      <PersonAvatar personId={m.id} name={m.name} />
                    </Morph>
                  }
                  title={m.name}
                  titleMorph={personMorph(m.id, "name")}
                  subtitle={balanceText(m.balance.net)}
                  href
                  zoomHref={`/person/${m.id}`}
                />
              ))}
            </Card>
            <SectionLabel>BILLS</SectionLabel>
            {d.splits.length ? (
              <Card>
                {d.splits.map((s, i) => (
                  <ListRow
                    key={s.id}
                    first={i === 0}
                    symbol="receipt.fill"
                    title={s.description}
                    subtitle={`${formatDay(s.date)} · ${s.paidBy ? `${s.paidBy.name} paid` : "You paid"} · your share ${formatAmount(s.myShare)}`}
                    right={
                      <Text
                        style={{
                          color: c.foreground,
                          fontSize: 15,
                          fontWeight: "600",
                          fontVariant: ["tabular-nums"],
                        }}
                      >
                        {formatAmount(s.total)}
                      </Text>
                    }
                    zoomHref={`/bill?id=${s.id}`}
                  />
                ))}
              </Card>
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

const styles = StyleSheet.create({
  hero: { alignItems: "center", gap: 8, paddingVertical: 6 },
});
