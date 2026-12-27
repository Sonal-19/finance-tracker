import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Link } from "@/components/menu-link";
import { Morph, txnMorph } from "@/components/morph";
import { type RowAction } from "@/components/native/rows";
import { SymbolView } from "@/components/symbol";
import { EntityIcon } from "@/components/ui";
import { confirmDelete } from "@/lib/actions";
import { copyText } from "@/lib/clipboard";
import { formatDay, formatSignedAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { pressedStyle, useTapGuard } from "@/lib/press";
import { type Txn, useDeleteTransaction } from "@/lib/queries";
import { isGuest } from "@/lib/session";
import { useColors } from "@/lib/theme";

export const LIST_ROW_H = 88;

function ListBody({
  txn,
  first,
  last,
}: {
  txn: Txn;
  first: boolean;
  last: boolean;
}) {
  const c = useColors();
  const credit = txn.type === "credit";
  const files = txn.attachmentCount ?? 0;
  return (
    <View
      style={[
        styles.listRow,
        { backgroundColor: c.card },
        first && styles.top,
        last && styles.bottom,
      ]}
    >
      <Morph id={txnMorph(txn.id, "icon")}>
        <EntityIcon
          icon={txn.category.icon}
          name={txn.category.name}
          color={txn.category.color ?? c.muted}
          size={44}
        />
      </Morph>
      <View
        style={[
          styles.listText,
          !last && {
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: c.border,
          },
        ]}
      >
        <View style={styles.line}>
          <Morph id={txnMorph(txn.id, "title")} style={styles.hug}>
            <Text
              style={[styles.title, { color: c.foreground }]}
              numberOfLines={1}
            >
              {txn.note || txn.category.name}
            </Text>
          </Morph>
          <Morph id={txnMorph(txn.id, "amount")}>
            <Text
              style={[styles.amount, { color: credit ? c.income : c.expense }]}
              numberOfLines={1}
            >
              {formatSignedAmount(txn.amount, txn.type)}
            </Text>
          </Morph>
        </View>
        <Morph id={txnMorph(txn.id, "meta")} style={styles.hugLine}>
          <Text style={[styles.meta, { color: c.muted }]} numberOfLines={1}>
            {(txn as { _sync?: string })._sync ? "Waiting to sync · " : ""}
            {formatDay(txn.date)} · {txn.category.name}
          </Text>
        </Morph>
        <View style={styles.line}>
          <SymbolView name="creditcard" size={12} tintColor={c.muted} />
          <Text
            style={[styles.small, styles.grow, { color: c.muted }]}
            numberOfLines={1}
          >
            {txn.account.name}
          </Text>
          {txn.agent ? (
            <>
              <SymbolView name="sparkles" size={12} tintColor={c.muted} />
              <Text style={[styles.small, { color: c.muted }]}>
                {txn.agent.name}
              </Text>
            </>
          ) : null}
          {txn.splitId || txn.sharedSplitId ? (
            <SymbolView name="person.2.fill" size={12} tintColor={c.muted} />
          ) : null}
          {files ? (
            <>
              <SymbolView name="paperclip" size={12} tintColor={c.muted} />
              <Text style={[styles.small, { color: c.muted }]}>{files}</Text>
            </>
          ) : null}
        </View>
      </View>
    </View>
  );
}

export function useTxnActions(txn: Txn) {
  const del = useDeleteTransaction();
  const edit = () =>
    txn.splitId
      ? router.push(`/bill?id=${txn.splitId}`)
      : router.push({ pathname: "/add", params: { id: txn.id } });
  const canSplit =
    txn.type === "debit" && !txn.splitId && !txn.sharedSplitId && !isGuest();
  const duplicate = () =>
    router.push({ pathname: "/add", params: { copy: txn.id } });
  const remove = () =>
    txn.splitId ? edit() : confirmDelete(txn.id, (id) => del.mutate(id));
  const share = () => router.push(`/share-card?txn=${txn.id}`);
  const copyAmount = () => {
    copyText((txn.amount / 100).toFixed(2));
    haptic("success");
  };
  const menu: RowAction[] = [
    {
      title: txn.splitId ? "Open bill" : "Edit",
      icon: txn.splitId ? "person.2" : "pencil",
      onPress: edit,
    },
    ...(canSplit
      ? [
          {
            title: "Split with people",
            icon: "person.2.badge.plus" as const,
            onPress: () => router.push(`/bill?fromTxn=${txn.id}`),
          },
        ]
      : []),
    {
      title: "Duplicate",
      icon: "plus.square.on.square",
      onPress: duplicate,
    },
    { title: "Copy amount", icon: "doc.on.doc", onPress: copyAmount },
    { title: "Share", icon: "square.and.arrow.up", onPress: share },
    ...(txn.splitId
      ? []
      : [
          {
            title: "Delete",
            icon: "trash" as const,
            destructive: true,
            onPress: remove,
          },
        ]),
  ];
  return { edit, duplicate, remove, share, menu };
}

export function TxnLink({
  txn,
  list,
}: {
  txn: Txn;
  list: { first: boolean; last: boolean };
}) {
  const { menu } = useTxnActions(txn);
  const tap = useTapGuard();
  return (
    <Link href={`/transaction/${txn.id}`} asChild>
      <Link.Trigger>
        <Link.AppleZoom>
          <Pressable
            onPressIn={(e) => {
              tap.onPressIn(e);
              haptic("select");
            }}
            onPress={(e) => {
              if (tap.moved(e)) e.preventDefault();
            }}
            style={({ pressed }) => [styles.full, pressedStyle(pressed)]}
          >
            <ListBody txn={txn} first={list.first} last={list.last} />
          </Pressable>
        </Link.AppleZoom>
      </Link.Trigger>
      <Link.Preview />
      <Link.Menu>
        {menu.map((a) => (
          <Link.MenuAction key={a.title} {...a} />
        ))}
      </Link.Menu>
    </Link>
  );
}

const styles = StyleSheet.create({
  full: { width: "100%" },
  title: { fontSize: 16, fontWeight: "600" },
  meta: { fontSize: 13 },
  amount: { fontSize: 16, fontWeight: "600", fontVariant: ["tabular-nums"] },
  listRow: {
    height: LIST_ROW_H,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingLeft: 16,
  },
  listText: {
    flex: 1,
    alignSelf: "stretch",
    justifyContent: "center",
    gap: 3,
    marginRight: 16,
  },
  line: { flexDirection: "row", alignItems: "center", gap: 5 },
  grow: { flex: 1 },
  hug: { flexShrink: 1, marginRight: "auto" },
  hugLine: { alignSelf: "flex-start", maxWidth: "100%" },
  top: { borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  bottom: { borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
  small: { fontSize: 13 },
});
