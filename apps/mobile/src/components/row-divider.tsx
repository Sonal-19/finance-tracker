import { useState } from "react";
import { type LayoutChangeEvent, StyleSheet, View } from "react-native";

import { useColors } from "@/lib/theme";

/** Where a row's text starts, for its `RowDivider`. Put `onLayout` on the
 * row's text column (a direct child of the row). */
export function useTextInset(fallback = 16) {
  const [left, setLeft] = useState(fallback);
  const onLayout = (e: LayoutChangeEvent) => {
    const x = Math.round(e.nativeEvent.layout.x);
    if (x !== left) setLeft(x);
  };
  return { left, onLayout };
}

/**
 * The hairline over a grouped-list row, Notes-style: it starts under the
 * text (not the icon) and stops short of the card's right edge, the same as
 * the transaction list. The row must not clip it (it sits at the top).
 */
export function RowDivider({ left }: { left: number }) {
  const c = useColors();
  return (
    <View
      pointerEvents="none"
      style={[styles.line, { left, backgroundColor: c.separator }]}
    />
  );
}

const styles = StyleSheet.create({
  line: {
    position: "absolute",
    top: 0,
    right: 16,
    height: StyleSheet.hairlineWidth,
  },
});
