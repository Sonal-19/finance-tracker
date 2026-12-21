import { router, Stack } from "expo-router";
import { Alert, ScrollView, Text, View } from "react-native";

import { pageMorph } from "@/components/morph";
import { PageTitle, usePageScroll } from "@/components/page-title";
import { PullRefresh } from "@/components/pull-refresh";
import {
  Card,
  Empty,
  EntityIcon,
  ListRow,
  SectionLabel,
  ui,
} from "@/components/ui";
import { showActionSheet } from "@/lib/action-sheet";
import { formatAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { accountTypeLabel } from "@/lib/icons";
import { type Account, useAccountAction } from "@/lib/manage";
import { useAccounts } from "@/lib/queries";
import { useColors } from "@/lib/theme";

/** Payment methods (accounts): balances, default, archive. */
export default function AccountsScreen() {
  const page = usePageScroll();
  const c = useColors();
  const q = useAccounts();
  const act = useAccountAction();
  const all = q.data?.accounts ?? [];
  const active = all.filter((a) => a.status === "active");
  const archived = all.filter((a) => a.status === "archived");

  const menu = (a: Account) => {
    const options =
      a.status === "archived"
        ? ["Edit", "Restore", "Delete", "Cancel"]
        : a.defaultSince
          ? ["Edit", "Cancel"]
          : ["Edit", "Make default", "Archive", "Delete", "Cancel"];
    haptic("medium");
    showActionSheet(
      {
        title: a.name,
        options,
        cancelButtonIndex: options.length - 1,
        destructiveButtonIndex: options.indexOf("Delete"),
      },
      (i) => {
        const pick = options[i];
        if (pick === "Edit") router.push(`/accounts/edit?id=${a.id}`);
        else if (pick === "Make default")
          act.mutate({ id: a.id, action: "default" });
        else if (pick === "Archive")
          act.mutate({ id: a.id, action: "archive" });
        else if (pick === "Restore")
          act.mutate({ id: a.id, action: "restore" });
        else if (pick === "Delete")
          Alert.alert(
            `Delete ${a.name}?`,
            a.usage > 0
              ? "It has history, so it can only be archived."
              : "This can't be undone.",
            [
              { text: "Cancel", style: "cancel" },
              {
                text: "Delete",
                style: "destructive",
                onPress: () => act.mutate({ id: a.id, action: "delete" }),
              },
            ],
          );
      },
    );
  };

  const row = (a: Account, i: number) => (
    <ListRow
      key={a.id}
      first={i === 0}
      left={<EntityIcon icon={a.icon} color={a.color} />}
      title={a.name}
      subtitle={`${accountTypeLabel(a.type)}${a.defaultSince ? " · Default" : ""}`}
      right={
        <Text
          style={{
            fontSize: 16,
            fontWeight: "600",
            fontVariant: ["tabular-nums"],
            color: a.balance < 0 ? c.expense : c.foreground,
          }}
        >
          {formatAmount(a.balance)}
        </Text>
      }
      onPress={() => router.push(`/accounts/edit?id=${a.id}`)}
      onLongPress={() => menu(a)}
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
        {active.length ? <Card>{active.map(row)}</Card> : null}
        {!q.data ? <Empty>{q.error?.message ?? "Loading…"}</Empty> : null}
        {archived.length ? (
          <>
            <SectionLabel>ARCHIVED</SectionLabel>
            <Card>{archived.map(row)}</Card>
          </>
        ) : null}
        <Text style={{ color: c.muted, fontSize: 13, marginHorizontal: 4 }}>
          Touch and hold for more. Ones with history are archived, not deleted.
        </Text>
      </ScrollView>
    </>
  );
}
