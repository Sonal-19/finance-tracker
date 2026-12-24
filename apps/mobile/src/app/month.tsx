import { Stack } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";

import { EmptyAction } from "@/components/empty-action";
import { MonthCard, monthHighlights } from "@/components/month/month-card";
import { shareMonth } from "@/components/month/share-month";
import { useMonth } from "@/components/month/use-month";
import { pageMorph } from "@/components/morph";
import { PageTitle, usePageScroll } from "@/components/page-title";
import { PullRefresh } from "@/components/pull-refresh";
import { Highlights } from "@/components/txns/cards";
import { CategoriesModule } from "@/components/txns/categories-module";
import { TxnList } from "@/components/txns/txn-list";
import { Empty, SectionLabel } from "@/components/ui";
import { IOS } from "@/lib/platform";
import { useToolbarIcon } from "@/lib/toolbar-icons";

export default function MonthScreen() {
  const page = usePageScroll();
  const v = useMonth();
  const tb_share = useToolbarIcon("square.and.arrow.up");
  const { c, s, category, list, running } = v;
  const tiles = monthHighlights(v);

  return (
    <>
      <Stack.Screen options={{ title: IOS ? "" : v.title }} />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon={tb_share}
          accessibilityLabel="Share summary"
          onPress={() => s && shareMonth(s, running)}
        />
      </Stack.Toolbar>
      <ScrollView
        {...page.scroll}
        style={{ backgroundColor: c.background }}
        contentContainerStyle={[styles.content, page.padTop]}
        refreshControl={<PullRefresh onRefresh={v.refresh} />}
      >
        <View style={styles.inset}>
          <PageTitle title={v.title} morph={pageMorph("month")} />
        </View>
        {s ? (
          <>
            <MonthCard v={v} />
            {tiles.length ? <Highlights items={tiles} /> : null}
            {v.categories.length ? (
              <CategoriesModule
                title="Where it went"
                categories={v.categories}
                selected={category ? [category.id] : []}
                onToggle={v.toggle}
              />
            ) : (
              <>
                <Empty>Nothing spent in {v.title}.</Empty>
                {running ? (
                  <EmptyAction label="Add an expense" href="/add?type=debit" />
                ) : null}
              </>
            )}
            {list.length ? (
              <View style={styles.list}>
                <View style={styles.inset}>
                  <SectionLabel>
                    {category
                      ? category.name.toUpperCase()
                      : "BIGGEST EXPENSES"}
                  </SectionLabel>
                </View>
                <TxnList groups={[{ key: "month", txns: list }]} />
              </View>
            ) : null}
          </>
        ) : (
          <Empty>{v.summary.error?.message ?? "Loading…"}</Empty>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingBottom: 60, paddingTop: 8 },
  inset: { paddingHorizontal: 16 },
  list: { gap: 8 },
});
