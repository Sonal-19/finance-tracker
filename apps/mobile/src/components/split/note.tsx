import { withAlpha } from "$/lib/utils/theme";
import type { SFSymbol } from "expo-symbols";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { SymbolView } from "@/components/symbol";
import { useColors } from "@/lib/theme";

/** A line on a card saying where a bill or payment stands. */
export function Note({
  symbol,
  tone = "quiet",
  children,
}: {
  symbol: SFSymbol;
  tone?: "ask" | "warn" | "quiet";
  children: ReactNode;
}) {
  const c = useColors();
  const color =
    tone === "ask" ? c.primary : tone === "warn" ? c.warning : c.muted;
  return (
    <View
      style={[
        styles.note,
        {
          backgroundColor:
            tone === "quiet" ? c.background : withAlpha(color, 0.12),
        },
      ]}
    >
      <SymbolView name={symbol} size={14} tintColor={color} />
      <Text
        style={[
          styles.text,
          { color: tone === "quiet" ? c.muted : c.foreground },
        ]}
      >
        {children}
      </Text>
    </View>
  );
}

/** "Pending confirmation" / "Not received" for a payment that doesn't count
 * (yet); null for a confirmed one. Same words everywhere it shows. */
export function paymentStatusText(
  status: "confirmed" | "pending" | "rejected" | undefined,
  /** Who has to confirm it ("you", or a name). */
  who: string,
) {
  return status === "pending"
    ? `Pending confirmation from ${who}`
    : status === "rejected"
      ? `Not received, says ${who}`
      : null;
}

const styles = StyleSheet.create({
  note: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  text: { flexShrink: 1, fontSize: 13 },
});
