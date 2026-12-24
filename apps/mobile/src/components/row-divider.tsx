import { useState } from "react";
import { type LayoutChangeEvent, StyleSheet, View } from "react-native";

import { useColors } from "@/lib/theme";

export function useTextInset(fallback = 16) {
  const [left, setLeft] = useState(fallback);
  const onLayout = (e: LayoutChangeEvent) => {
    const x = Math.round(e.nativeEvent.layout.x);
    if (x !== left) setLeft(x);
  };
  return { left, onLayout };
}

export function RowDivider({ left }: { left: number }) {
  const c = useColors();
  return (
    <View
      pointerEvents="none"
      style={[styles.line, { left, backgroundColor: c.border }]}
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
