import { onColor } from "$/lib/utils/theme";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { ClaimList, LinkList } from "@/components/link-list";
import { bookMorph, Morph } from "@/components/morph";
import { PageTitle, usePageScroll } from "@/components/page-title";
import { PullRefresh } from "@/components/pull-refresh";
import { Card, EntityIcon, ListRow, ui } from "@/components/ui";
import { formatAmount, fromAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import {
  bookLinkUrl,
  useBookClaims,
  useBookLinks,
  useDeleteLink,
} from "@/lib/links";
import { useBooks } from "@/lib/manage";
import { IOS } from "@/lib/platform";
import { pressedStyle, rippleClip, useRipple } from "@/lib/press";
import { useIsGuest } from "@/lib/session";
import { useColors } from "@/lib/theme";
import { useToolbarIcon } from "@/lib/toolbar-icons";

/** One book: its totals, public links and the payments people report. */
export default function BookScreen() {
  const page = usePageScroll();
  const c = useColors();
  const ripple = useRipple();
  const tb_pencil = useToolbarIcon("pencil");
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const guest = useIsGuest();
  const books = useBooks();
  const book = books.data?.find((b) => b.id === id);
  const links = useBookLinks();
  const claims = useBookClaims(guest ? 0 : id);
  const del = useDeleteLink("book");
  const mine = (links.data ?? []).filter((l) => l.bookId === id);
  const separate = book?.totals === "separate";

  const refresh = () =>
    Promise.all([books.refetch(), links.refetch(), claims.refetch()]);

  return (
    <>
      <Stack.Screen options={{ title: IOS ? "" : (book?.name ?? "") }} />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon={tb_pencil}
          accessibilityLabel="Edit book"
          onPress={() => router.push(`/books/edit?id=${id}`)}
        />
      </Stack.Toolbar>
      <ScrollView
        {...page.scroll}
        style={{ backgroundColor: c.background }}
        contentContainerStyle={[ui.screen, page.padTop]}
        refreshControl={<PullRefresh onRefresh={() => void refresh()} />}
      >
        <PageTitle title={book?.name ?? ""} morph={bookMorph(id, "name")} />
        {book ? (
          <View style={styles.hero}>
            <Morph id={bookMorph(id, "icon")}>
              <EntityIcon icon={book.icon} color={book.color} size={56} />
            </Morph>
            <Morph id={bookMorph(id, "amount")}>
              <Text
                style={[
                  styles.big,
                  {
                    color:
                      separate && book.outstanding > 0
                        ? c.expense
                        : c.foreground,
                  },
                ]}
              >
                {separate
                  ? book.outstanding > 0
                    ? formatAmount(book.outstanding)
                    : "Paid"
                  : formatAmount(book.spent)}
              </Text>
            </Morph>
            <Text style={{ color: c.muted, fontSize: 15 }}>
              {separate
                ? book.outstanding > 0
                  ? "still due back to you"
                  : "Nothing is due"
                : `spent · ${book.count} ${book.count === 1 ? "entry" : "entries"}`}
            </Text>
          </View>
        ) : null}

        {book && separate ? (
          <Card>
            <ListRow
              first
              symbol="arrow.up.right.circle.fill"
              title="Spent on their behalf"
              right={<Amount value={book.spent} />}
            />
            <ListRow
              symbol="arrow.down.left.circle.fill"
              title="Paid back"
              right={<Amount value={book.received} />}
            />
          </Card>
        ) : null}

        {book && separate && book.outstanding > 0 ? (
          <Pressable
            onPress={() => {
              haptic("tap");
              router.push({
                pathname: "/add",
                params: {
                  type: "credit",
                  amount: fromAmount(book.outstanding),
                  bookId: String(id),
                  note: `Paid back: ${book.name}`,
                },
              });
            }}
            android_ripple={ripple}
            style={({ pressed }) => [
              styles.cta,
              { backgroundColor: c.income },
              rippleClip,
              pressedStyle(pressed, 0.85),
            ]}
          >
            <Text style={[styles.ctaText, { color: onColor(c.income) }]}>
              Mark as paid
            </Text>
          </Pressable>
        ) : null}

        {guest ? (
          <Text style={[styles.note, { color: c.muted }]}>
            Share links need a free account: sign in from Settings to send
            someone a read-only page of this book with your UPI QR.
          </Text>
        ) : (
          <>
            <ClaimList kind="book" claims={claims.data ?? []} />
            <LinkList
              links={mine}
              urlOf={bookLinkUrl}
              newHref={`/books/link?bookId=${id}`}
              editHref={(lid) => `/books/link?bookId=${id}&id=${lid}`}
              onDelete={del}
              due={separate ? book?.outstanding : null}
              intro={
                links.isPending
                  ? "Loading…"
                  : "Send someone a read-only page of this book, with an optional password and your UPI QR so they can pay you back."
              }
            />
          </>
        )}
      </ScrollView>
    </>
  );
}

function Amount({ value }: { value: number }) {
  const c = useColors();
  return (
    <Text
      style={{
        color: c.foreground,
        fontSize: 15,
        fontWeight: "600",
        fontVariant: ["tabular-nums"],
      }}
    >
      {formatAmount(value)}
    </Text>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: "center", gap: 6, paddingVertical: 8 },
  big: { fontSize: 32, fontWeight: "700", fontVariant: ["tabular-nums"] },
  cta: { borderRadius: 14, paddingVertical: 14, alignItems: "center" },
  ctaText: { fontSize: 17, fontWeight: "700" },
  note: { fontSize: 13, marginHorizontal: 4 },
});
