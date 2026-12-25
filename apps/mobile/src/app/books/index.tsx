import { router, Stack } from "expo-router";
import { ScrollView, Text } from "react-native";

import { bookMorph, pageMorph } from "@/components/morph";
import { PageTitle, usePageScroll } from "@/components/page-title";
import { PullRefresh } from "@/components/pull-refresh";
import { Empty, ListRow, RowCard, SectionLabel, ui } from "@/components/ui";
import { holdProps, useEntityActions } from "@/lib/entity-actions";
import { formatAmount } from "@/lib/format";
import { type Book, useBooks } from "@/lib/manage";
import { useColors } from "@/lib/theme";

export default function BooksScreen() {
  const page = usePageScroll();
  const c = useColors();
  const q = useBooks();
  const actionsOf = useEntityActions("books");
  const all = q.data ?? [];
  const active = all.filter((b) => b.status === "active");
  const archived = all.filter((b) => b.status === "archived");

  const row = (b: Book, i: number) => {
    const separate = b.totals === "separate";
    const tags = [
      b.defaultSince ? "Default" : null,
      separate ? "Kept separate" : null,
      `${b.count} ${b.count === 1 ? "entry" : "entries"}`,
      b.pendingClaims
        ? `${b.pendingClaims} payment claim${b.pendingClaims === 1 ? "" : "s"}`
        : null,
    ].filter(Boolean);
    return (
      <ListRow
        key={b.id}
        first={i === 0}
        lead={{ icon: b.icon, color: b.color }}
        leadMorph={bookMorph(b.id, "icon")}
        title={b.name}
        titleMorph={bookMorph(b.id, "name")}
        subtitle={tags.join(" · ")}
        value={{
          text: separate
            ? b.outstanding > 0
              ? `${formatAmount(b.outstanding)} due`
              : "Paid"
            : formatAmount(b.spent),
          color: separate && b.outstanding > 0 ? c.expense : c.foreground,
        }}
        valueMorph={bookMorph(b.id, "amount")}
        zoomHref={`/books/${b.id}`}
        href
        {...holdProps(b.name, actionsOf(b))}
        dim={b.status === "archived"}
      />
    );
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Text
              onPress={() => router.push("/books/edit")}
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
        <PageTitle title={"Books"} morph={pageMorph("books")} />
        {!q.data ? <Empty>{q.error?.message ?? "Loading…"}</Empty> : null}
        {active.length ? <RowCard>{active.map(row)}</RowCard> : null}
        {archived.length ? (
          <>
            <SectionLabel>ARCHIVED</SectionLabel>
            <RowCard>{archived.map(row)}</RowCard>
          </>
        ) : null}
        <Text style={{ color: c.muted, fontSize: 13, marginHorizontal: 4 }}>
          Books say who an entry was for: Personal, Family, Office… Pick one
          when adding an entry. Open one to share it with a link or answer
          payments people report.
        </Text>
      </ScrollView>
    </>
  );
}
