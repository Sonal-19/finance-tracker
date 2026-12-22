import { onColor } from "$/lib/utils/theme";
import { router } from "expo-router";
import { type ReactNode, useEffect } from "react";
import { View } from "react-native";

import { HintBubble } from "@/components/hint-bubble";
import {
  glyphOf,
  leadSpec,
  NativeRow,
  RowCard,
} from "@/components/native/rows.android";
import { useTxnActions } from "@/components/transaction-row";
import type { TxnGroup } from "@/components/txns/txn-list";
import { formatDay, formatSignedAmount } from "@/lib/format";
import { useHint } from "@/lib/hints";
import { usePrefs } from "@/lib/prefs";
import type { Txn } from "@/lib/queries";
import { useColors } from "@/lib/theme";

export type { TxnGroup } from "@/components/txns/txn-list";
export const TXN_HEADER_H = 56;

/**
 * Android: each group is one native Material 3 list (`RowCard`), its rows
 * swiped like Gmail's: slide right to edit, left to delete, let go to act.
 * Touch and hold for the rest. The iPhone uses the system list
 * (`txn-list.tsx`).
 */
export function TxnList({
  groups,
  inset = 16,
}: {
  groups: TxnGroup[];
  inset?: number;
}) {
  const swipe = usePrefs((s) => s.swipe);
  const hint = useHint("txn-swipe", swipe && groups.length > 0);
  const { show, done } = hint;
  // First time on this phone: say what a swipe does, for a few seconds.
  useEffect(() => {
    if (!show) return;
    const t = setTimeout(done, 6000);
    return () => clearTimeout(t);
  }, [show, done]);
  return (
    <>
      {show ? <HintBubble text="Swipe right to edit, left to delete" /> : null}
      {groups.map((g) => (
        <Group key={g.key} header={g.header} inset={inset}>
          {g.txns.map((t) => (
            <TxnRow key={t.id} txn={t} dated={!g.header} />
          ))}
        </Group>
      ))}
    </>
  );
}

function Group(p: { header?: ReactNode; inset: number; children: ReactNode }) {
  return (
    <View>
      {p.header ? (
        <View style={{ height: TXN_HEADER_H }}>{p.header}</View>
      ) : null}
      <View style={{ marginHorizontal: p.inset }}>
        <RowCard>{p.children}</RowCard>
      </View>
    </View>
  );
}

/** `dated`: show the day, where no heading says it. */
function TxnRow({ txn, dated }: { txn: Txn; dated: boolean }) {
  const c = useColors();
  const swipe = usePrefs((s) => s.swipe);
  const a = useTxnActions(txn);
  const waiting = !!(txn as { _sync?: string })._sync;
  const title = txn.note || txn.category.name;
  const split = !!txn.splitId;
  return (
    <NativeRow
      spec={{
        title,
        bold: true,
        subtitle: [
          waiting && "Waiting to sync",
          dated && formatDay(txn.date),
          title !== txn.category.name && txn.category.name,
          txn.account.name,
        ]
          .filter(Boolean)
          .join(" · "),
        subtitleLines: 1,
        lead: leadSpec(
          {
            icon: txn.category.icon,
            name: txn.category.name,
            color: txn.category.color,
          },
          c,
        ),
        value: {
          text: formatSignedAmount(txn.amount, txn.type),
          color: txn.type === "credit" ? c.income : c.expense,
          glyphs: [
            (split || txn.sharedSplitId) && glyphOf("person.2.fill"),
            txn.attachmentCount && glyphOf("paperclip"),
          ]
            .filter(Boolean)
            .join(""),
        },
      }}
      onPress={() => router.push(`/transaction/${txn.id}`)}
      menu={a.menu}
      swipeStart={
        swipe
          ? {
              title: split ? "Open bill" : "Edit",
              icon: split ? "person.2" : "pencil",
              background: c.primary,
              tint: c.onPrimary,
              onPress: a.edit,
            }
          : null
      }
      swipeEnd={
        swipe && !split
          ? {
              title: "Delete",
              icon: "trash",
              background: c.destructive,
              tint: onColor(c.destructive),
              onPress: a.remove,
            }
          : null
      }
    />
  );
}
