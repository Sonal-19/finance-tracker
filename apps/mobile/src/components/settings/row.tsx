import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ListRow, type ListRowProps, RowCard } from "@/components/native/rows";
import { useColors } from "@/lib/theme";

/** One settings row: icon, title, optional subtitle and a control. `icon` is
 * drawn instead of `symbol` (a brand mark), only in a `custom` section. */
export function Row({
  icon,
  ...props
}: Omit<ListRowProps, "left" | "wrap"> & { icon?: ReactNode }) {
  return <ListRow {...props} left={icon} wrap />;
}

/** A titled group of rows (title optional). `custom`: it holds more than
 * `Row`s, so Android can't draw it as one native list. */
export function Section(props: {
  title?: string;
  custom?: boolean;
  children: ReactNode;
}) {
  const c = useColors();
  const Group = props.custom ? SettingsCard : RowCard;
  return (
    <>
      {props.title ? (
        <Text style={[styles.section, { color: c.muted }]}>{props.title}</Text>
      ) : null}
      <Group>{props.children}</Group>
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
});
