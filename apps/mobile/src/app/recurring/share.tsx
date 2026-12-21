import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { Footnote } from "@/components/form-rows";
import { PersonAvatar } from "@/components/person-avatar";
import { SheetScrollView } from "@/components/sheet-scroll";
import { SymbolView } from "@/components/symbol";
import { Card, Empty, SectionLabel, SheetHeader, ui } from "@/components/ui";
import {
  CURRENCY_SYMBOL,
  formatAmount,
  fromAmount,
  toAmount,
} from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useRipple } from "@/lib/press";
import { useRecurring, useSetRuleShares } from "@/lib/recurring";
import { usePeople } from "@/lib/split";
import { useColors } from "@/lib/theme";

const STATUS: Record<string, string> = {
  pending: "Invited",
  accepted: "Added it",
  declined: "Declined",
};

/**
 * Who a recurring entry is shared with, and each one's part. Only people
 * tagged by @username can get it: each is asked, and once they accept
 * their copy follows yours.
 */
export default function RecurringShareSheet() {
  const c = useColors();
  const iconRipple = useRipple({ borderless: true });
  const ripple = useRipple();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const rule = useRecurring().data?.find((r) => r.id === id);
  const people = (usePeople().data ?? []).filter((p) => p.linkedUserId);
  const save = useSetRuleShares();
  // personId → rupees typed
  const [picked, setPicked] = useState<Record<number, string>>({});
  const [reinvite, setReinvite] = useState<Record<number, boolean>>({});
  const filled = useRef(false);

  useEffect(() => {
    if (!rule || filled.current) return;
    filled.current = true;
    setPicked(
      Object.fromEntries(
        rule.shares.map((s) => [s.personId, fromAmount(s.amount)]),
      ),
    );
  }, [rule]);

  const ids = Object.keys(picked).map(Number);
  const total = ids.reduce((s, p) => s + toAmount(picked[p] ?? ""), 0);
  const left = (rule?.amount ?? 0) - total;
  const unpriced = ids.some((p) => toAmount(picked[p] ?? "") <= 0);
  const valid = !!rule && !unpriced && left >= 0;
  // Save stays tappable; a save that can't go says why.
  const [tried, setTried] = useState(false);

  /** Everyone picked (and you) pay the same. */
  const evenly = (list: number[]) => {
    if (!rule || !list.length) return {};
    const each = Math.floor(rule.amount / (list.length + 1));
    return Object.fromEntries(list.map((p) => [p, fromAmount(each)]));
  };

  const toggle = (personId: number) => {
    haptic("select");
    setPicked((cur) => {
      const on = personId in cur;
      const list = on ? ids.filter((p) => p !== personId) : [...ids, personId];
      // Re-split evenly unless amounts were typed by hand.
      const even = evenly(ids);
      const untouched = ids.every((p) => cur[p] === even[p]);
      if (untouched) return evenly(list);
      const next = { ...cur };
      if (on) delete next[personId];
      else next[personId] = evenly(list)[personId] ?? "";
      return next;
    });
  };

  const submit = () => {
    if (!valid) {
      haptic("warning");
      setTried(true);
      return;
    }
    save.mutate(
      {
        id,
        shares: ids.map((p) => ({
          personId: p,
          amount: toAmount(picked[p] ?? ""),
          ...(reinvite[p] ? { reinvite: true } : {}),
        })),
      },
      { onSuccess: () => router.back() },
    );
  };

  return (
    <SheetScrollView
      style={{ backgroundColor: c.background }}
      contentContainerStyle={ui.sheet}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      contentInsetAdjustmentBehavior="automatic"
    >
      <SheetHeader
        title="Share recurring"
        saving={save.isPending}
        onSave={submit}
      />
      {rule ? (
        <Footnote>
          {rule.note || "This entry"}: {formatAmount(rule.amount)} each time.
          Everyone you add is asked first; once they accept, their own copy
          follows yours (amount, dates, pause).
        </Footnote>
      ) : null}

      <SectionLabel>PEOPLE ON SPENTOWL</SectionLabel>
      {people.length ? (
        <Card>
          {people.map((p, i) => {
            const on = p.id in picked;
            const share = rule?.shares.find((s) => s.personId === p.id);
            const declined = share?.status === "declined";
            return (
              <View
                key={p.id}
                style={[
                  styles.row,
                  i > 0 && {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: c.border,
                  },
                ]}
              >
                <Pressable
                  android_ripple={ripple}
                  style={styles.who}
                  onPress={() => toggle(p.id)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                >
                  <SymbolView
                    name={on ? "checkmark.circle.fill" : "circle"}
                    size={24}
                    tintColor={on ? c.primary : c.muted}
                  />
                  <PersonAvatar
                    personId={p.id}
                    name={p.name}
                    linked
                    size={32}
                  />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{ color: c.foreground, fontSize: 16 }}
                      numberOfLines={1}
                    >
                      {p.name}
                    </Text>
                    <Text style={{ color: c.muted, fontSize: 13 }}>
                      {[
                        p.username ? `@${p.username}` : null,
                        share ? STATUS[share.status] : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                  </View>
                </Pressable>
                {on ? (
                  <View style={styles.amountBox}>
                    <Text style={{ color: c.muted, fontSize: 16 }}>
                      {CURRENCY_SYMBOL}
                    </Text>
                    <TextInput
                      value={picked[p.id]}
                      onChangeText={(v) =>
                        setPicked((cur) => ({
                          ...cur,
                          [p.id]: v.replace(/[^0-9.]/g, ""),
                        }))
                      }
                      keyboardType="decimal-pad"
                      style={[styles.amountInput, { color: c.foreground }]}
                      accessibilityLabel={`${p.name}'s part`}
                    />
                  </View>
                ) : null}
                {on && declined ? (
                  <Pressable
                    android_ripple={iconRipple}
                    onPress={() => {
                      haptic("select");
                      setReinvite((r) => ({ ...r, [p.id]: !r[p.id] }));
                    }}
                    hitSlop={6}
                  >
                    <Text
                      style={{
                        color: c.primary,
                        fontSize: 13,
                        fontWeight: "600",
                      }}
                    >
                      {reinvite[p.id] ? "Will ask again" : "Ask again"}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </Card>
      ) : (
        <Empty>
          Only people tagged by @username can share an entry. Tag someone in
          Split & share first.
        </Empty>
      )}

      {rule && ids.length ? (
        <Footnote error={left < 0 || (tried && unpriced)}>
          {left < 0
            ? `That's ${formatAmount(-left)} more than the whole amount.`
            : tried && unpriced
              ? "Give everyone you picked an amount."
              : `Your part: ${formatAmount(left)} of ${formatAmount(rule.amount)}.`}
        </Footnote>
      ) : rule?.shares.length ? (
        <Footnote>Saving with nobody picked stops sharing it.</Footnote>
      ) : null}
    </SheetScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  who: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  amountBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    minWidth: 80,
    justifyContent: "flex-end",
  },
  amountInput: {
    fontSize: 16,
    fontWeight: "600",
    minWidth: 56,
    textAlign: "right",
    fontVariant: ["tabular-nums"],
  },
});
