import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { SymbolView } from "@/components/symbol";
import { EntityIcon } from "@/components/ui";
import { CURRENCY_SYMBOL, formatAmount, formatDay } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { rippleClip, useRipple } from "@/lib/press";
import type { PublicPerson } from "@/lib/public-links";
import { useColors } from "@/lib/theme";

import { s } from "./link.styles";
import { st } from "./person-parts.styles";

type Activity = PublicPerson["activity"][number];

type Bill = Extract<Activity, { kind: "split" }>;

type Payment = Extract<Activity, { kind: "settlement" }>;

export const first = (name: string) => name.split(" ")[0] ?? name;

const METHODS: Record<string, string> = {
  equal: "equally",
  exact: `by exact ${CURRENCY_SYMBOL}`,
  percent: "by %",
  shares: "by shares",
};

export function byMonth(items: Activity[]) {
  const months: { month: string; yourShare: number; items: Activity[] }[] = [];
  for (const a of items) {
    const month = a.date.slice(0, 7);
    let m = months[months.length - 1];
    if (m?.month !== month) {
      m = { month, yourShare: 0, items: [] };
      months.push(m);
    }
    m.items.push(a);
    if (a.kind === "split") m.yourShare += a.yourShare;
  }
  return months;
}

function balanceText(n: number, owner: string) {
  if (Math.abs(n) < 1) return "settled";
  return n > 0
    ? `you owe ${formatAmount(n)}`
    : `${owner} owes you ${formatAmount(-n)}`;
}

export function GroupChip({
  on,
  label,
  icon,
  color,
  onPress,
}: {
  on: boolean;
  label: string;
  icon?: string | null;
  color?: string | null;
  onPress: () => void;
}) {
  const c = useColors();
  const ripple = useRipple();
  return (
    <Pressable
      android_ripple={ripple}
      onPress={() => {
        haptic("select");
        onPress();
      }}
      style={[
        rippleClip,
        st.chip,
        {
          borderColor: on ? c.primary : c.border,
          backgroundColor: on ? c.primary : c.card,
          paddingLeft: icon !== undefined ? 4 : 12,
        },
      ]}
    >
      {icon !== undefined ? (
        <EntityIcon icon={icon} color={color} size={24} />
      ) : null}
      <Text style={{ color: on ? c.onPrimary : c.foreground, fontSize: 14 }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function BillRow({
  bill,
  owner,
  running,
  first: isFirst,
}: {
  bill: Bill;
  owner: string;
  running: boolean;
  first: boolean;
}) {
  const c = useColors();
  const ripple = useRipple();
  const [open, setOpen] = useState(false);
  const effect =
    bill.effect > 0
      ? { text: `+${formatAmount(bill.effect)} you owe`, color: c.expense }
      : bill.effect < 0
        ? {
            text: `${formatAmount(-bill.effect)} ${owner} owes you`,
            color: c.income,
          }
        : {
            text:
              bill.agreement === "awaiting"
                ? "doesn't count yet: you haven't agreed to it"
                : `not between you and ${owner}`,
            color: c.muted,
          };
  return (
    <View
      style={
        !isFirst && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderColor: c.border,
        }
      }
    >
      <Pressable
        android_ripple={ripple}
        onPress={() => {
          haptic("select");
          setOpen((o) => !o);
        }}
        style={({ pressed }) => [
          st.row,
          pressed && !ripple && { backgroundColor: c.surface },
        ]}
        accessibilityState={{ expanded: open }}
      >
        {bill.category ? (
          <EntityIcon icon={bill.category.icon} color={bill.category.color} />
        ) : (
          <View style={[st.roundIcon, { backgroundColor: c.accent }]}>
            <SymbolView
              name="receipt.fill"
              size={17}
              tintColor={c.accentText}
            />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text
            style={{ color: c.foreground, fontWeight: "500" }}
            numberOfLines={1}
          >
            {bill.description}
          </Text>
          <Text style={{ color: c.muted, fontSize: 12 }} numberOfLines={1}>
            {[
              formatDay(bill.date.slice(0, 10)),
              `${bill.paidBy.kind === "you" ? "You" : bill.paidBy.name} paid ${formatAmount(bill.total)}`,
              bill.group?.name,
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
          <Text
            style={[s.tabular, { color: effect.color, fontSize: 12 }]}
            numberOfLines={1}
          >
            {effect.text}
          </Text>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={[s.tabular, { color: c.foreground, fontWeight: "600" }]}>
            {formatAmount(bill.yourShare)}
          </Text>
          <Text style={{ color: c.muted, fontSize: 11 }}>your share</Text>
        </View>
        <SymbolView
          name={open ? "chevron.up" : "chevron.down"}
          size={13}
          tintColor={c.muted}
        />
      </Pressable>
      {open ? (
        <View style={[st.detail, { backgroundColor: c.surface }]}>
          <Text style={{ color: c.muted, fontSize: 12 }}>
            {[
              `${bill.people} ${bill.people === 1 ? "person" : "people"}`,
              METHODS[bill.method] && `split ${METHODS[bill.method]}`,
              bill.category?.name,
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
          {bill.shares.map((sh) => (
            <View key={`${sh.name}-${sh.amount}`} style={st.share}>
              <Text
                style={{
                  color: c.foreground,
                  flex: 1,
                  fontWeight: sh.who === "you" ? "700" : "400",
                }}
                numberOfLines={1}
              >
                {sh.name}
              </Text>
              <Text
                style={[
                  s.tabular,
                  {
                    color: c.foreground,
                    fontWeight: sh.who === "you" ? "700" : "400",
                  },
                ]}
              >
                {formatAmount(sh.amount)}
              </Text>
            </View>
          ))}
          {bill.note ? (
            <Text style={{ color: c.muted, fontSize: 12 }}>{bill.note}</Text>
          ) : null}
          {running ? (
            <Text style={{ color: c.muted, fontSize: 12 }}>
              Balance after this: {balanceText(bill.balanceAfter, owner)}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export function PaymentRow({
  payment,
  owner,
  running,
  first: isFirst,
}: {
  payment: Payment;
  owner: string;
  running: boolean;
  first: boolean;
}) {
  const c = useColors();
  const youPaid = payment.direction === "you_paid";
  return (
    <View
      style={[
        st.row,
        !isFirst && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderColor: c.border,
        },
      ]}
    >
      <View style={[st.roundIcon, { backgroundColor: c.surface }]}>
        <SymbolView name="banknote.fill" size={17} tintColor={c.income} />
      </View>
      <View style={{ flex: 1 }}>
        <Text
          style={{ color: c.foreground, fontWeight: "500" }}
          numberOfLines={1}
        >
          {youPaid ? `You paid ${owner}` : `${owner} paid you`}
        </Text>
        <Text style={{ color: c.muted, fontSize: 12 }} numberOfLines={1}>
          {[
            formatDay(payment.date.slice(0, 10)),
            payment.note,
            payment.status === "pending" &&
              `waiting for ${youPaid ? owner : "you"} to confirm`,
            running && balanceText(payment.balanceAfter, owner),
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      </View>
      <Text
        style={[
          s.tabular,
          {
            color: payment.status === "pending" ? c.muted : c.income,
            fontWeight: "600",
          },
        ]}
      >
        {formatAmount(payment.amount)}
      </Text>
    </View>
  );
}
