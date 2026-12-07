import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { type SFSymbol, SymbolView } from "@/components/symbol";
import { useColors } from "@/lib/theme";

/** One settings row: icon, title, optional subtitle and a control. */
export function Row(props: {
  symbol: SFSymbol;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  first?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={props.onPress}
      disabled={!props.onPress}
      style={({ pressed }) => [
        styles.row,
        !props.first && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: c.border,
        },
        pressed && { opacity: 0.6 },
      ]}
    >
      <SymbolView name={props.symbol} size={22} tintColor={c.primary} />
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, { color: c.foreground }]}>
          {props.title}
        </Text>
        {props.subtitle ? (
          <Text style={[styles.rowSub, { color: c.muted }]}>
            {props.subtitle}
          </Text>
        ) : null}
      </View>
      {props.right}
    </Pressable>
  );
}

/** A titled group of rows (title optional). */
export function Section(props: { title?: string; children: ReactNode }) {
  const c = useColors();
  return (
    <>
      {props.title ? (
        <Text style={[styles.section, { color: c.muted }]}>{props.title}</Text>
      ) : null}
      <SettingsCard>{props.children}</SettingsCard>
    </>
  );
}

export function SettingsCard(props: { children: ReactNode; padded?: boolean }) {
  const c = useColors();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: c.card },
        props.padded && styles.padded,
      ]}
    >
      {props.children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, overflow: "hidden" },
  padded: { padding: 16, gap: 4 },
  section: { fontSize: 13, fontWeight: "600", marginTop: 12, marginLeft: 4 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 16 },
  rowSub: { fontSize: 13 },
});
