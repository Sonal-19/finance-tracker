import { StyleSheet, View } from "react-native";
import { PickMenu } from "@/components/native/pick-menu";
import { useBookScope, useBookScopeStore } from "@/lib/book-scope";
import { haptic } from "@/lib/haptics";
import { symbolFor } from "@/lib/icons";
import { mdFor } from "@/lib/md-symbols";
import { useColors } from "@/lib/theme";

/**
 * Which book Home and Transactions show (the web's header switcher; one
 * choice for both screens): a round header button drawn with the chosen
 * book's own icon and colour (a plain book for All books), opening a list
 * of book names. Hidden with fewer than two active books.
 */
export function BookSwitcher(props: { size?: number }) {
  const c = useColors();
  const { book, list } = useBookScope();
  const setBookId = useBookScopeStore((s) => s.setBookId);
  if (list.length < 2) return null;
  const size = props.size ?? 40;
  const sf = book ? symbolFor(book.icon) : "books.vertical.fill";
  return (
    // Fixed size: a self-sizing SwiftUI host can measure wrong in a row.
    <View
      style={[
        styles.round,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: c.card,
        },
      ]}
    >
      <PickMenu
        icon={{ ios: sf, android: mdFor(sf) }}
        label={book ? `Book: ${book.name}` : "Book: All books"}
        title="Show entries from"
        value={book ? String(book.id) : "all"}
        options={[
          { value: "all", label: "All books" },
          ...list.map((b) => ({ value: String(b.id), label: b.name })),
        ]}
        onChange={(v) => {
          haptic("select");
          setBookId(v === "all" ? null : Number(v));
        }}
        color={book?.color ?? c.primary}
        size={size}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  round: { alignItems: "center", justifyContent: "center" },
});
