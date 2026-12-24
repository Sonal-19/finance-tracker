import { router } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { NativeButton } from "@/components/native/button";
import { Card, SectionLabel } from "@/components/ui";
import { formatAmount, formatDay } from "@/lib/format";
import {
  useAgreeSplit,
  useAnswerSettlement,
  useDisputeSplit,
  usePendingSettlements,
  useSharedSplits,
} from "@/lib/split-answers";
import { useColors } from "@/lib/theme";

/**
 * What waits for the user, with the answer one tap away: payments to confirm
 * and bills to agree to (from everyone, or only the `userId` a person's screen
 * is about), then their own payments others still have to confirm.
 */
export function NeedsYou({ userId }: { userId?: number }) {
  const c = useColors();
  const payments = usePendingSettlements().data;
  const shared = useSharedSplits().data ?? [];
  const answer = useAnswerSettlement();
  const agree = useAgreeSplit();
  const dispute = useDisputeSplit();
  const mine = <T extends { userId: number | null }>(xs: T[] = []) =>
    xs.filter((x) => userId === undefined || x.userId === userId);
  const toConfirm = mine(payments?.toConfirm);
  const waiting = mine(payments?.waiting);
  const bills = shared.filter(
    (s) =>
      s.agreement === "awaiting" &&
      (userId === undefined || s.ownerId === userId),
  );
  // Already on their screen: only the full list links to the chat.
  const chat = (id: number | null) =>
    id && userId === undefined ? (
      <NativeButton
        size="small"
        variant="glass"
        color={c.foreground}
        label="Chat"
        onPress={() => router.push(`/chat/u${id}`)}
      />
    ) : null;

  return (
    <>
      {toConfirm.length || bills.length ? (
        <>
          <SectionLabel>NEEDS YOUR ANSWER</SectionLabel>
          <Card>
            {toConfirm.map((p, i) => (
              <Item
                key={`p${p.id}`}
                first={i === 0}
                title={`${p.name} says they paid you`}
                amount={p.amount}
                sub={[formatDay(p.date), p.note, "counts once you confirm"]}
              >
                {chat(p.userId)}
                <NativeButton
                  size="small"
                  variant="glass"
                  color={c.foreground}
                  label="Not received"
                  disabled={answer.isPending}
                  onPress={() => answer.mutate({ id: p.id, answer: "reject" })}
                />
                <NativeButton
                  size="small"
                  label="Confirm"
                  disabled={answer.isPending}
                  onPress={() => answer.mutate({ id: p.id, answer: "confirm" })}
                />
              </Item>
            ))}
            {bills.map((s, i) => (
              <Item
                key={`s${s.id}`}
                first={i === 0 && !toConfirm.length}
                title={`${s.ownerName} added “${s.description}”`}
                amount={s.myShare}
                sub={[
                  formatDay(s.date),
                  `your share of ${formatAmount(s.total)}`,
                  s.dispute === "open"
                    ? "you disputed it"
                    : "counts once you agree",
                ]}
              >
                {chat(s.ownerId)}
                {s.dispute === "open" ? null : (
                  <NativeButton
                    size="small"
                    variant="glass"
                    color={c.foreground}
                    label="Dispute"
                    disabled={dispute.isPending}
                    onPress={() => dispute.ask(s, s.ownerName)}
                  />
                )}
                <NativeButton
                  size="small"
                  label="Agree"
                  disabled={agree.isPending}
                  onPress={() => agree.mutate(s.id)}
                />
              </Item>
            ))}
          </Card>
        </>
      ) : null}
      {waiting.length ? (
        <>
          <SectionLabel>PENDING CONFIRMATION</SectionLabel>
          <Card>
            {waiting.map((p, i) => (
              <Item
                key={p.id}
                first={i === 0}
                title={`You paid ${p.name}`}
                amount={p.amount}
                sub={[
                  formatDay(p.date),
                  p.note,
                  `counts once ${p.name} confirms`,
                ]}
              />
            ))}
          </Card>
        </>
      ) : null}
    </>
  );
}

function Item(props: {
  first: boolean;
  title: string;
  amount: number;
  sub: (string | null)[];
  children?: ReactNode;
}) {
  const c = useColors();
  return (
    <View
      style={[
        styles.item,
        !props.first && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: c.separator,
        },
      ]}
    >
      <View style={styles.head}>
        <Text style={[styles.title, { color: c.foreground }]}>
          {props.title}
        </Text>
        <Text style={[styles.amount, { color: c.foreground }]}>
          {formatAmount(props.amount)}
        </Text>
      </View>
      <Text style={{ color: c.muted, fontSize: 13 }}>
        {props.sub.filter(Boolean).join(" · ")}
      </Text>
      {props.children ? (
        <View style={styles.buttons}>{props.children}</View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  item: { gap: 6, paddingHorizontal: 16, paddingVertical: 12 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  title: { flex: 1, fontSize: 16, fontWeight: "600" },
  amount: { fontSize: 16, fontWeight: "700", fontVariant: ["tabular-nums"] },
  buttons: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 8,
    marginTop: 4,
  },
});
