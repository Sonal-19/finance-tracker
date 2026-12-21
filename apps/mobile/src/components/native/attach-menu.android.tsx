import { Pressable, StyleSheet, Text } from "react-native";

import { SymbolView } from "@/components/symbol";
import { showActionSheet } from "@/lib/action-sheet";
import { ATTACH_SOURCES, attachSources } from "@/lib/attachments";
import { haptic } from "@/lib/haptics";

import type { AttachMenuProps } from "./attach-menu";

/** The row opens a Material bottom sheet of sources. */
export function AttachMenu(p: AttachMenuProps) {
  return (
    <Pressable
      accessibilityRole="button"
      android_ripple={{ color: p.muted }}
      onPress={() => {
        haptic("tap");
        const sources = attachSources();
        const options = [
          ...sources.map((s) => ATTACH_SOURCES[s].label),
          "Cancel",
        ];
        showActionSheet(
          { title: p.title, options, cancelButtonIndex: options.length - 1 },
          (i) => {
            const s = sources[i];
            if (s) p.onPick(s);
          },
        );
      }}
      style={[styles.row, p.style]}
    >
      <SymbolView name="paperclip" size={20} tintColor={p.color} />
      <Text style={[styles.title, { color: p.color }]}>{p.title}</Text>
      {p.detail ? (
        <Text style={[styles.detail, { color: p.muted }]}>{p.detail}</Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 52,
    paddingHorizontal: 16,
  },
  title: { flex: 1, fontSize: 16 },
  detail: { fontSize: 14 },
});
