import { onColor } from "$/lib/utils/color-math";
import type { ShareUpi } from "$/lib/utils/share";
import { Text, View } from "react-native";

import { SymbolView } from "@/components/symbol";
import { formatAmount, formatDay } from "@/lib/format";
import { symbolFor } from "@/lib/icons";
import type { Palette } from "@/lib/theme";

import { styles } from "./share-card-panels.styles";

export type CardData = { upi?: ShareUpi | null } & (
  | {
      kind: "txn";
      title: string;
      sub: string | null;
      amount: number | null;
      type: "credit" | "debit";
      icon?: string | null;
      color?: string | null;
      date: string | null;
      split: boolean;
    }
  | {
      kind: "balance";
      name: string;
      me: string | null;
      net: number;
      showAmount: boolean;
    }
);

const first = (name: string) => name.trim().split(/\s+/)[0] ?? name;

export function TxnPanel({
  data,
  c,
}: {
  data: Extract<CardData, { kind: "txn" }>;
  c: Palette;
}) {
  const credit = data.type === "credit";
  const chip = data.color ?? c.primary;
  return (
    <>
      <View style={styles.topRow}>
        <View style={[styles.chip, { backgroundColor: chip }]}>
          <SymbolView
            name={data.icon ? symbolFor(data.icon) : "banknote.fill"}
            size={22}
            tintColor={onColor(chip)}
          />
        </View>
        {data.date ? (
          <View style={[styles.tag, { backgroundColor: c.surface }]}>
            <Text style={[styles.tagText, { color: c.muted }]}>
              {formatDay(data.date)}
            </Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.label, { color: c.muted }]}>
        {data.split
          ? "MY SHARE OF A SPLIT BILL"
          : credit
            ? "RECEIVED"
            : "SPENT"}
      </Text>
      {data.amount !== null ? (
        <Text
          style={[styles.amount, { color: credit ? c.income : c.expense }]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {credit ? "+" : "−"}
          {formatAmount(Math.abs(data.amount))}
        </Text>
      ) : null}
      <Text
        style={[
          styles.title,
          { color: c.foreground },
          data.amount === null && styles.titleBig,
        ]}
        numberOfLines={2}
      >
        {data.title}
      </Text>
      {data.sub ? (
        <Text style={[styles.sub, { color: c.muted }]} numberOfLines={1}>
          {data.sub}
        </Text>
      ) : null}
    </>
  );
}

export function BalancePanel({
  data,
  c,
}: {
  data: Extract<CardData, { kind: "balance" }>;
  c: Palette;
}) {
  const settled = Math.abs(data.net) < 1;
  const me = data.me ? first(data.me) : "me";
  const them = first(data.name);
  const line = settled
    ? `${them} and ${me} are all square`
    : data.net > 0
      ? `${them} owes ${me}`
      : `${me} owes ${them}`;
  return (
    <>
      <View style={styles.topRow}>
        <View style={styles.faces}>
          <Face name={data.me ?? "Me"} c={c} />
          <View style={{ marginLeft: -10 }}>
            <Face name={data.name} c={c} />
          </View>
        </View>
        <View style={[styles.tag, { backgroundColor: c.surface }]}>
          <Text style={[styles.tagText, { color: c.muted }]}>
            SPLIT & SHARE
          </Text>
        </View>
      </View>
      <Text style={[styles.label, { color: c.muted }]}>
        {settled ? "BALANCE" : "OUTSTANDING"}
      </Text>
      <Text
        style={[styles.amount, { color: settled ? c.income : c.foreground }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {settled
          ? "Settled up"
          : data.showAmount
            ? formatAmount(Math.abs(data.net))
            : data.net > 0
              ? "Owed to me"
              : "I owe"}
      </Text>
      <Text style={[styles.title, { color: c.foreground }]} numberOfLines={2}>
        {line}
      </Text>
      {settled ? null : (
        <Text style={[styles.sub, { color: c.muted }]}>
          Settle up by UPI whenever convenient.
        </Text>
      )}
    </>
  );
}

function Face({ name, c }: { name: string; c: Palette }) {
  return (
    <View
      style={[styles.face, { backgroundColor: c.primary, borderColor: c.card }]}
    >
      <Text style={[styles.faceText, { color: c.onPrimary }]}>
        {name.trim().slice(0, 1).toUpperCase()}
      </Text>
    </View>
  );
}
