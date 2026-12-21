import { StyleSheet, View } from "react-native";

import { TransactionRow } from "@/components/transaction-row";
import type { TxnGroup } from "@/components/txns/txn-list";
import { useColors } from "@/lib/theme";

export type { TxnGroup } from "@/components/txns/txn-list";
export const TXN_HEADER_H = 56;

/** Android: our own rows with the gesture-handler swipe (`TransactionRow`)
 * in a rounded card per group. The iPhone uses the system list
 * (`txn-list.tsx`). */
export function TxnList({
  groups,
  inset = 16,
}: {
  groups: TxnGroup[];
  inset?: number;
}) {
  const c = useColors();
  return (
    <>
      {groups.map((g) => (
        <View key={g.key}>
          {g.header ? (
            <View style={{ height: TXN_HEADER_H }}>{g.header}</View>
          ) : null}
          <View
            style={[
              styles.card,
              { marginHorizontal: inset, backgroundColor: c.card },
            ]}
          >
            {g.txns.map((t, i) => (
              <View key={t.id}>
                <TransactionRow txn={t} />
                {i < g.txns.length - 1 ? (
                  <View
                    style={[styles.separator, { backgroundColor: c.separator }]}
                  />
                ) : null}
              </View>
            ))}
          </View>
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, overflow: "hidden" },
  separator: {
    position: "absolute",
    bottom: 0,
    left: 68,
    right: 16,
    height: StyleSheet.hairlineWidth,
  },
});
