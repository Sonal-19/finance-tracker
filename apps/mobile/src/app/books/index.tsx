import { router, Stack } from "expo-router";
import { Alert, ScrollView, Text } from "react-native";

import { bookMorph, Morph, pageMorph } from "@/components/morph";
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
import { type Book, useBookAction, useBooks } from "@/lib/manage";
import { useColors } from "@/lib/theme";

/**
 * Books: who an entry was for. `separate` books (paid on someone's behalf)
 * show what's still due back; the rest only what was spent.
 */
export default function BooksScreen() {
  const page = usePageScroll();
  const c = useColors();
  const q = useBooks();
  const act = useBookAction();
  const all = q.data ?? [];
  const active = all.filter((b) => b.status === "active");
  const archived = all.filter((b) => b.status === "archived");

  const menu = (b: Book) => {
    const options =
      b.status === "archived"
        ? ["Edit", "Restore", "Delete", "Cancel"]
        : b.defaultSince
          ? ["Edit", "Cancel"]
          : ["Edit", "Make default", "Archive", "Delete", "Cancel"];
    haptic("medium");
    showActionSheet(
      {
        title: b.name,
        options,
        cancelButtonIndex: options.length - 1,
        destructiveButtonIndex: options.indexOf("Delete"),
      },
      (i) => {
        const pick = options[i];
        if (pick === "Edit") router.push(`/books/edit?id=${b.id}`);
        else if (pick === "Make default")
          act.mutate({ id: b.id, action: "default" });
        else if (pick === "Archive")
          act.mutate({ id: b.id, action: "archive" });
        else if (pick === "Restore")
          act.mutate({ id: b.id, action: "restore" });
        else if (pick === "Delete")
          Alert.alert(
            `Delete ${b.name}?`,
            b.usage > 0
              ? "It has history, so it can only be archived."
              : "This can't be undone.",
            [
              { text: "Cancel", style: "cancel" },
              {
                text: "Delete",
                style: "destructive",
                onPress: () => act.mutate({ id: b.id, action: "delete" }),
              },
            ],
          );
      },
    );
  };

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
        left={
          <Morph id={bookMorph(b.id, "icon")}>
            <EntityIcon icon={b.icon} color={b.color} />
          </Morph>
        }
        title={b.name}
        titleMorph={bookMorph(b.id, "name")}
        subtitle={tags.join(" · ")}
        right={
          <Morph id={bookMorph(b.id, "amount")}>
            <Text
              style={{
                fontSize: 15,
                fontWeight: "600",
                fontVariant: ["tabular-nums"],
                color: separate && b.outstanding > 0 ? c.expense : c.foreground,
              }}
            >
              {separate
                ? b.outstanding > 0
                  ? `${formatAmount(b.outstanding)} due`
                  : "Paid"
                : formatAmount(b.spent)}
            </Text>
          </Morph>
        }
        zoomHref={`/books/${b.id}`}
        href
        onLongPress={() => menu(b)}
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
        {active.length ? <Card>{active.map(row)}</Card> : null}
        {archived.length ? (
          <>
            <SectionLabel>ARCHIVED</SectionLabel>
            <Card>{archived.map(row)}</Card>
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
