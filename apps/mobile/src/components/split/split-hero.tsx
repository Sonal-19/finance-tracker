import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Morph } from "@/components/morph";
import { useColors } from "@/lib/theme";

/**
 * The top of a person's and a group's screen, one layout for both (and like
 * the transaction screen): icon, name and a line about them in a row, then
 * the big amount, then the action tiles (`children`: stacked `ActionButton`s).
 * The morph ids fly the parts from the row that was tapped.
 */
export function SplitHero(props: {
  lead: ReactNode;
  leadMorph: string;
  title: string;
  titleMorph: string;
  meta: string;
  amountLabel: string;
  amount: string;
  amountMorph?: string;
  /** Defaults to the text colour. */
  amountColor?: string;
  /** A line under the amount. */
  foot?: string;
  children: ReactNode;
}) {
  const c = useColors();
  const muted = [styles.meta, { color: c.muted }];
  const amount = (
    <Text
      style={[styles.amount, { color: props.amountColor ?? c.foreground }]}
      numberOfLines={1}
      adjustsFontSizeToFit
    >
      {props.amount}
    </Text>
  );
  return (
    <>
      <View style={styles.hero}>
        <View style={styles.top}>
          <Morph id={props.leadMorph}>{props.lead}</Morph>
          <View style={styles.text}>
            <Morph id={props.titleMorph} style={styles.hug}>
              <Text
                style={[styles.name, { color: c.foreground }]}
                numberOfLines={2}
                accessibilityRole="header"
              >
                {props.title}
              </Text>
            </Morph>
            <Text style={muted} numberOfLines={1}>
              {props.meta}
            </Text>
          </View>
        </View>
        <View style={styles.balance}>
          <Text style={muted}>{props.amountLabel}</Text>
          {props.amountMorph ? (
            <Morph id={props.amountMorph} style={styles.hug}>
              {amount}
            </Morph>
          ) : (
            amount
          )}
          {props.foot ? <Text style={muted}>{props.foot}</Text> : null}
        </View>
      </View>
      <View style={styles.actions}>{props.children}</View>
    </>
  );
}

const styles = StyleSheet.create({
  hero: { gap: 14, paddingTop: 4 },
  top: { flexDirection: "row", alignItems: "center", gap: 14 },
  text: { flex: 1, gap: 2 },
  /** As wide as the text: the flyer moves this box. */
  hug: { alignSelf: "flex-start", maxWidth: "100%" },
  name: { fontSize: 26, fontWeight: "700" },
  meta: { fontSize: 15 },
  balance: { gap: 2 },
  amount: { fontSize: 40, fontWeight: "700", fontVariant: ["tabular-nums"] },
  actions: { flexDirection: "row", gap: 10 },
});
