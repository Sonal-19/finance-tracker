import { router, Stack } from "expo-router";
import { Alert, ScrollView, Text } from "react-native";

import { pageMorph } from "@/components/morph";
import { PageTitle, usePageScroll } from "@/components/page-title";
import { PullRefresh } from "@/components/pull-refresh";
import { Empty, ListRow, RowCard, SectionLabel, ui } from "@/components/ui";
import { showActionSheet } from "@/lib/action-sheet";
import { haptic } from "@/lib/haptics";
import { type Category, useDeleteCategory } from "@/lib/manage";
import { ANDROID } from "@/lib/platform";
import { useCategories } from "@/lib/queries";
import { useColors } from "@/lib/theme";

export default function CategoriesScreen() {
  const page = usePageScroll();
  const c = useColors();
  const q = useCategories();
  const remove = useDeleteCategory();
  const all = q.data ?? [];

  const askDelete = (cat: Category) => {
    haptic("warning");
    if (cat.txnCount === 0) {
      Alert.alert(`Delete ${cat.name}?`, "This can't be undone.", [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => remove.mutate({ id: cat.id }),
        },
      ]);
      return;
    }
    // Used: its entries move to another category of the same type first.
    const targets = all.filter((x) => x.type === cat.type && x.id !== cat.id);
    const options = [...targets.map((t) => t.name), "Cancel"];
    showActionSheet(
      {
        title: `Delete ${cat.name}`,
        message: `Move its ${cat.txnCount} ${cat.txnCount === 1 ? "entry" : "entries"} to:`,
        options,
        cancelButtonIndex: options.length - 1,
      },
      (i) => {
        const target = targets[i];
        if (target) remove.mutate({ id: cat.id, reassignTo: target.id });
      },
    );
  };

  const menu = (cat: Category) =>
    showActionSheet(
      {
        title: cat.name,
        options: ["Edit", "Delete", "Cancel"],
        destructiveButtonIndex: 1,
        cancelButtonIndex: 2,
      },
      (i) => {
        if (i === 0) router.push(`/categories/edit?id=${cat.id}`);
        if (i === 1) askDelete(cat);
      },
    );

  const section = (type: "debit" | "credit", label: string) => {
    const rows = all.filter((x) => x.type === type);
    if (!rows.length) return null;
    return (
      <>
        <SectionLabel>{label}</SectionLabel>
        <RowCard>
          {rows.map((cat, i) => (
            <ListRow
              key={cat.id}
              first={i === 0}
              lead={{
                icon: cat.icon,
                color: cat.color,
                size: ANDROID ? 40 : 32,
              }}
              title={cat.name}
              subtitle={
                cat.txnCount
                  ? `${cat.txnCount} ${cat.txnCount === 1 ? "entry" : "entries"}`
                  : null
              }
              href
              onPress={() => router.push(`/categories/edit?id=${cat.id}`)}
              onLongPress={() => menu(cat)}
            />
          ))}
        </RowCard>
      </>
    );
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Text
              onPress={() => router.push("/categories/edit")}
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
        <PageTitle title={"Categories"} morph={pageMorph("categories")} />
        {!q.data ? <Empty>{q.error?.message ?? "Loading…"}</Empty> : null}
        {section("debit", "EXPENSES")}
        {section("credit", "INCOME")}
      </ScrollView>
    </>
  );
}
