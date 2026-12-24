import { Stack } from "expo-router";

import { useBookScope, useBookScopeStore } from "@/lib/book-scope";
import { haptic } from "@/lib/haptics";
import { symbolFor } from "@/lib/icons";
import { useColors } from "@/lib/theme";
import { useToolbarIcon } from "@/lib/toolbar-icons";

export function useBookMenu() {
  const c = useColors();
  const { book, list } = useBookScope();
  const setBookId = useBookScopeStore((s) => s.setBookId);
  const icon = useToolbarIcon(
    book ? symbolFor(book.icon) : "books.vertical.fill",
  );
  if (list.length < 2) return null;
  const pick = (id: number | null) => {
    haptic("select");
    setBookId(id);
  };
  return (
    <Stack.Toolbar.Menu
      icon={icon}
      tintColor={book?.color ?? c.primary}
      title="Show entries from"
      accessibilityLabel={book ? `Book: ${book.name}` : "Book: All books"}
    >
      <Stack.Toolbar.MenuAction isOn={!book} onPress={() => pick(null)}>
        All books
      </Stack.Toolbar.MenuAction>
      {list.map((b) => (
        <Stack.Toolbar.MenuAction
          key={b.id}
          isOn={book?.id === b.id}
          onPress={() => pick(b.id)}
        >
          {b.name}
        </Stack.Toolbar.MenuAction>
      ))}
    </Stack.Toolbar.Menu>
  );
}
