import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { ScrollView, StyleSheet, Text } from "react-native";

import { ClaimList } from "@/components/claim-list";
import { EntityToolbar, EntityTxns } from "@/components/entity-page";
import { LinkList } from "@/components/link-list";
import { bookMorph } from "@/components/morph";
import { ActionButton } from "@/components/native/action-button";
import { usePageScroll } from "@/components/page-title";
import { PullRefresh } from "@/components/pull-refresh";
import { SplitHero } from "@/components/split/split-hero";
import { Empty, EntityIcon, ui } from "@/components/ui";
import { useEntityActions } from "@/lib/entity-actions";
import { formatAmount, fromAmount } from "@/lib/format";
import {
  bookLinkUrl,
  useBookClaims,
  useBookLinks,
  useDeleteLink,
} from "@/lib/links";
import { useBooks } from "@/lib/manage";
import { useIsGuest } from "@/lib/session";
import { useColors } from "@/lib/theme";

export default function BookScreen() {
  const page = usePageScroll();
  const c = useColors();
  const qc = useQueryClient();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const guest = useIsGuest();
  const books = useBooks();
  const book = books.data?.find((b) => b.id === id);
  const links = useBookLinks();
  const claims = useBookClaims(guest ? 0 : id);
  const del = useDeleteLink("book");
  const actionsOf = useEntityActions("books", () => router.back());
  const mine = (links.data ?? []).filter((l) => l.bookId === id);
  const separate = book?.totals === "separate";
  const due = separate ? book.outstanding : 0;

  const refresh = () =>
    Promise.all([
      books.refetch(),
      links.refetch(),
      claims.refetch(),
      qc.invalidateQueries({ queryKey: ["transactions"] }),
    ]);

  if (!book)
    return (
      <Empty>
        {books.isPending
          ? "Loading…"
          : (books.error?.message ?? "Book not found")}
      </Empty>
    );

  return (
    <>
      <EntityToolbar actions={actionsOf(book)} />
      <ScrollView
        {...page.scroll}
        style={{ backgroundColor: c.background }}
        contentContainerStyle={[ui.screen, page.padTop]}
        refreshControl={<PullRefresh onRefresh={() => void refresh()} />}
      >
        <SplitHero
          lead={<EntityIcon icon={book.icon} color={book.color} size={60} />}
          leadMorph={bookMorph(id, "icon")}
          title={book.name}
          titleMorph={bookMorph(id, "name")}
          meta={[
            `${book.count} ${book.count === 1 ? "entry" : "entries"}`,
            book.defaultSince ? "Default" : null,
            separate ? "Kept separate" : null,
            book.status === "archived" ? "Archived" : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          amountLabel={separate ? "Due back to you" : "Spent"}
          amount={
            separate && due <= 0
              ? "Paid"
              : formatAmount(separate ? due : book.spent)
          }
          amountMorph={bookMorph(id, "amount")}
          amountColor={due > 0 ? c.expense : undefined}
          foot={
            separate
              ? `Spent ${formatAmount(book.spent)} · Paid back ${formatAmount(book.received)}`
              : undefined
          }
        >
          {book.status === "active" ? (
            <ActionButton
              stacked
              label="Expense"
              symbol="plus.circle.fill"
              color={c.primary}
              onPress={() =>
                router.push({
                  pathname: "/add",
                  params: { type: "debit", bookId: String(id) },
                })
              }
            />
          ) : null}
          {due > 0 ? (
            <ActionButton
              stacked
              label="Mark paid"
              symbol="checkmark.circle.fill"
              color={c.primary}
              onPress={() =>
                router.push({
                  pathname: "/add",
                  params: {
                    type: "credit",
                    amount: fromAmount(due),
                    bookId: String(id),
                    note: `Paid back: ${book.name}`,
                  },
                })
              }
            />
          ) : null}
        </SplitHero>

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
              due={separate ? book.outstanding : null}
              intro={
                links.isPending
                  ? "Loading…"
                  : "Send someone a read-only page of this book, with an optional password and your UPI QR so they can pay you back."
              }
            />
          </>
        )}

        <EntityTxns only={{ bookId: id }} empty="Nothing in this book yet." />
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  note: { fontSize: 13, marginHorizontal: 4 },
});
