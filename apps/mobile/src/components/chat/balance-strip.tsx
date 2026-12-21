import { Pressable, StyleSheet, Text, View } from "react-native";

import type { RoomData } from "@/components/chat/types";
import { NativeButton } from "@/components/native/button";
import { SymbolView } from "@/components/symbol";
import { formatAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useRipple } from "@/lib/press";
import { useColors } from "@/lib/theme";

/** +₹ they owe you / −₹ you owe, or "settled". */
function Signed({ value }: { value: number }) {
  const c = useColors();
  return (
    <Text
      style={{
        color: Math.abs(value) < 1 ? c.muted : value > 0 ? c.income : c.expense,
        fontSize: 15,
        fontWeight: "600",
        fontVariant: ["tabular-nums"],
      }}
    >
      {Math.abs(value) < 1
        ? "settled"
        : `${value > 0 ? "+" : "−"}${formatAmount(Math.abs(value))}`}
    </Text>
  );
}

/**
 * Under the chat header: the balance between you (tap for how it adds up),
 * Add bill and Settle up. The group owner's breakdown lists each member
 * with their own Settle.
 */
export function BalanceStrip(props: {
  d: RoomData;
  open: boolean;
  setOpen: (fn: (o: boolean) => boolean) => void;
  onAddBill: () => void;
  onSettle: (memberPersonId?: number) => void;
}) {
  const c = useColors();
  const iconRipple = useRipple({ borderless: true });
  const ripple = useRipple();
  const { d, open, setOpen } = props;
  const net = d.balance.net;
  const groupOwner = d.room.kind === "group" && d.room.isOwner;
  const addBill = props.onAddBill;
  const settle = props.onSettle;
  return (
    <>
      <View
        style={[
          styles.strip,
          { backgroundColor: c.card, borderBottomColor: c.border },
        ]}
      >
        <Pressable
          android_ripple={ripple}
          onPress={() => {
            haptic("select");
            setOpen((o) => !o);
          }}
          style={styles.stripMain}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityHint="Shows how the balance adds up"
        >
          <Text
            style={{
              flexShrink: 1,
              color:
                Math.abs(net) < 1 ? c.muted : net > 0 ? c.income : c.expense,
              fontSize: 15,
              fontWeight: "600",
            }}
            numberOfLines={1}
          >
            {Math.abs(net) < 1
              ? "All settled"
              : net > 0
                ? `${groupOwner ? "They owe you" : "Owes you"} ${formatAmount(net)}`
                : `You owe ${formatAmount(-net)}`}
          </Text>
          <SymbolView
            name={open ? "chevron.up" : "chevron.down"}
            size={12}
            tintColor={c.muted}
          />
        </Pressable>
        {d.room.isOwner ? (
          <NativeButton
            variant="glass"
            size="small"
            label="Add bill"
            onPress={() => addBill()}
          />
        ) : null}
        {Math.abs(net) >= 1 ? (
          <NativeButton
            variant="glass"
            size="small"
            label="Settle up"
            onPress={() => settle()}
          />
        ) : null}
      </View>
      {open ? (
        <View
          style={[
            styles.breakdown,
            { backgroundColor: c.card, borderBottomColor: c.border },
          ]}
        >
          {groupOwner ? (
            d.balance.members.length ? (
              d.balance.members.map((m) => (
                <View key={m.personId} style={styles.memberRow}>
                  <Text
                    style={{ flex: 1, color: c.foreground, fontSize: 15 }}
                    numberOfLines={1}
                  >
                    {m.name}
                  </Text>
                  <Text
                    style={{
                      color:
                        Math.abs(m.net) < 1
                          ? c.muted
                          : m.net > 0
                            ? c.income
                            : c.expense,
                      fontSize: 15,
                      fontWeight: "600",
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    {Math.abs(m.net) < 1
                      ? "settled"
                      : `${m.net > 0 ? "+" : "−"}${formatAmount(Math.abs(m.net))}`}
                  </Text>
                  <Pressable
                    android_ripple={iconRipple}
                    onPress={() => settle(m.personId)}
                    disabled={Math.abs(m.net) < 1}
                    hitSlop={8}
                  >
                    <Text
                      style={{
                        color: Math.abs(m.net) < 1 ? c.muted : c.primary,
                        fontSize: 15,
                        fontWeight: "600",
                      }}
                    >
                      Settle
                    </Text>
                  </Pressable>
                </View>
              ))
            ) : (
              <Text style={{ color: c.muted, fontSize: 14 }}>
                No members yet.
              </Text>
            )
          ) : (
            <>
              <View style={styles.memberRow}>
                <Text style={{ flex: 1, color: c.foreground, fontSize: 15 }}>
                  From your bills with them
                </Text>
                <Signed value={d.balance.fromMyBooks} />
              </View>
              <View style={styles.memberRow}>
                <Text style={{ flex: 1, color: c.foreground, fontSize: 15 }}>
                  From {d.balance.other.name.split(" ")[0]}'s bills with you
                </Text>
                <Signed value={d.balance.fromTheirBooks} />
              </View>
            </>
          )}
          <Text style={{ color: c.muted, fontSize: 12 }}>
            {groupOwner
              ? "Overall with each member, across all bills and groups, the same as on the group page. Payments anyone records count here."
              : d.room.kind === "group"
                ? `Everything between you and ${d.balance.other.name.split(" ")[0]}, this group and any other bills. Payments either of you records count here.`
                : "Every bill and payment between you, whoever recorded it."}
          </Text>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  strip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  stripMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 6 },
  breakdown: {
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  memberRow: { flexDirection: "row", alignItems: "center", gap: 12 },
});
