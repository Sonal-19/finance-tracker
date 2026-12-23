import { router } from "expo-router";
import { StyleSheet, View } from "react-native";

import { NativeButton } from "@/components/native/button";
import { Note } from "@/components/split/note";
import type { ShownMessage } from "@/lib/chat";
import {
  useAgreeSplit,
  useDisputeSplit,
  useResolveDispute,
  useWithdrawDispute,
} from "@/lib/split-answers";
import { useColors } from "@/lib/theme";

type Bill = NonNullable<ShownMessage["split"]>;

/**
 * Where a bill stands and what the viewer can do about it, right on its card:
 * agree or dispute (whoever it was added for, always), withdraw, fix or
 * resolve (its owner).
 */
export function BillActions({ s }: { s: Bill }) {
  const c = useColors();
  const agree = useAgreeSplit();
  const dispute = useDisputeSplit();
  const withdraw = useWithdrawDispute();
  const resolve = useResolveDispute();
  const participant = s.role === "participant";
  const disputed = s.myDispute === "open";
  const open = s.disputes.filter((d) => d.status === "open");
  const waitingFor = s.needsMyAgreement ? [] : (s.awaiting ?? []);

  return (
    <>
      {s.needsMyAgreement && !disputed ? (
        <Note symbol="hand.raised.fill" tone="ask">
          Do you agree? It counts in your totals only once you do.
        </Note>
      ) : null}
      {waitingFor.length ? (
        <Note symbol="hourglass">
          Waiting for {waitingFor.map((w) => w.name).join(", ")} to agree. It
          counts between you after that.
        </Note>
      ) : null}
      {open.map((d) => (
        <View key={d.userId} style={styles.block}>
          <Note symbol="exclamationmark.triangle.fill" tone="warn">
            {d.isMe ? "You disputed this: " : `${d.name} disputed this: `}
            {d.reason}
          </Note>
          {s.role === "owner" ? (
            <View style={styles.row}>
              <NativeButton
                size="small"
                variant="glass"
                color={c.foreground}
                label="Edit bill"
                onPress={() => router.push(`/bill?id=${s.id}`)}
              />
              <NativeButton
                size="small"
                label="Resolve"
                disabled={resolve.isPending}
                onPress={() => resolve.mutate({ id: s.id, userId: d.userId })}
              />
            </View>
          ) : null}
        </View>
      ))}
      {!open.length && s.disputes.some((d) => d.status === "resolved") ? (
        <Note symbol="checkmark.circle.fill">Dispute resolved</Note>
      ) : null}
      {participant ? (
        <View style={styles.row}>
          {disputed ? (
            <NativeButton
              size="small"
              variant="glass"
              color={c.foreground}
              label="Withdraw dispute"
              disabled={withdraw.isPending}
              onPress={() => withdraw.mutate(s.id)}
            />
          ) : (
            <NativeButton
              size="small"
              variant="glass"
              color={c.foreground}
              label="Dispute"
              disabled={dispute.isPending}
              onPress={() => dispute.ask(s, s.owner.name)}
            />
          )}
          {s.needsMyAgreement ? (
            <NativeButton
              size="small"
              label="Agree"
              disabled={agree.isPending}
              onPress={() => agree.mutate(s.id)}
            />
          ) : null}
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  block: { gap: 8 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
