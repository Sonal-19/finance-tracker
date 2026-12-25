import { router, Stack } from "expo-router";
import { ScrollView, Text, View } from "react-native";

import { accountMorph, pageMorph } from "@/components/morph";
import { PageTitle, usePageScroll } from "@/components/page-title";
import { PullRefresh } from "@/components/pull-refresh";
import { Empty, ListRow, RowCard, SectionLabel, ui } from "@/components/ui";
import { holdProps, useEntityActions } from "@/lib/entity-actions";
import { formatAmount } from "@/lib/format";
import { accountTypeLabel } from "@/lib/icons";
import type { Account } from "@/lib/manage";
import { useAccounts } from "@/lib/queries";
import { useColors } from "@/lib/theme";

export default function AccountsScreen() {
  const page = usePageScroll();
  const c = useColors();
  const q = useAccounts();
  const actionsOf = useEntityActions("accounts");
  const all = q.data?.accounts ?? [];
  const active = all.filter((a) => a.status === "active");
  const archived = all.filter((a) => a.status === "archived");

  const row = (a: Account, i: number) => (
    <ListRow
      key={a.id}
      first={i === 0}
      lead={{ icon: a.icon, color: a.color }}
      leadMorph={accountMorph(a.id, "icon")}
      title={a.name}
      titleMorph={accountMorph(a.id, "name")}
      subtitle={`${accountTypeLabel(a.type)}${a.defaultSince ? " · Default" : ""}`}
      value={{
        text: formatAmount(a.balance),
        color: a.balance < 0 ? c.expense : c.foreground,
      }}
      valueMorph={accountMorph(a.id, "amount")}
      zoomHref={`/accounts/${a.id}`}
      {...holdProps(a.name, actionsOf(a))}
      dim={a.status === "archived"}
    />
  );

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Text
              onPress={() => router.push("/accounts/edit")}
              style={{ color: c.primary, fontSize: 17, fontWeight: "600" }}
              accessibilityRole="button"
            >
              Add
            </Text>
          ),
        }}
      />
      <ScrollView
        {...page.scroll}
        style={{ backgroundColor: c.background }}
        contentContainerStyle={[ui.screen, page.padTop]}
        refreshControl={<PullRefresh onRefresh={() => void q.refetch()} />}
      >
        <PageTitle title={"Payment methods"} morph={pageMorph("accounts")} />
        {q.data ? (
          <View style={{ flexDirection: "row", gap: 10 }}>
            {[
              ["Total", q.data.total, c.foreground],
              ["You have", q.data.assets, c.income],
              ["You owe", q.data.liabilities, c.expense],
            ].map(([label, value, color]) => (
              <View
                key={label as string}
                style={{
                  flex: 1,
                  backgroundColor: c.card,
                  borderRadius: 14,
                  padding: 12,
                  gap: 4,
                }}
              >
                <Text
                  style={{ color: c.muted, fontSize: 12, fontWeight: "600" }}
                >
                  {label}
                </Text>
                <Text
                  adjustsFontSizeToFit
                  numberOfLines={1}
                  style={{
                    color: color as string,
                    fontSize: 16,
                    fontWeight: "700",
                  }}
                >
                  {formatAmount(value as number)}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        {active.length ? <RowCard>{active.map(row)}</RowCard> : null}
        {!q.data ? <Empty>{q.error?.message ?? "Loading…"}</Empty> : null}
        {archived.length ? (
          <>
            <SectionLabel>ARCHIVED</SectionLabel>
            <RowCard>{archived.map(row)}</RowCard>
          </>
        ) : null}
        <Text style={{ color: c.muted, fontSize: 13, marginHorizontal: 4 }}>
          Tap to see its transactions, touch and hold for more. Ones with
          history are archived, not deleted.
        </Text>
      </ScrollView>
    </>
  );
}
