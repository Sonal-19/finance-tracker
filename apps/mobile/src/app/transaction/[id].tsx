import { router, Stack, useIsPreview, useLocalSearchParams } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { AttachmentStrip } from "@/components/attachment-strip";
import { Morph, txnMorph } from "@/components/morph";
import { OwlLoader } from "@/components/owl";
import { EntityIcon, ListRow, RowCard, SectionLabel } from "@/components/ui";
import { confirmDelete } from "@/lib/actions";
import {
  attachFrom,
  isLocalPdf,
  localPdfName,
  useAttachments,
  useDeleteAttachment,
  usePendingAttachments,
} from "@/lib/attachments";
import { copyText } from "@/lib/clipboard";
import { formatDay, formatSignedAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { queueAttachment } from "@/lib/outbox";
import { canCrop, cropSavedPhoto } from "@/lib/photo-crop";
import { IOS } from "@/lib/platform";
import { useDeleteTransaction, useTransaction } from "@/lib/queries";
import { useIsGuest } from "@/lib/session";
import { useColors } from "@/lib/theme";
import { useToolbarIcon } from "@/lib/toolbar-icons";

export default function TransactionScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useTransaction(Number(id));
  const del = useDeleteTransaction();
  const t = q.data;
  const guest = useIsGuest();
  const files = useAttachments(guest ? 0 : Number(id));
  const pendingFiles = usePendingAttachments(Number(id));
  const removeFile = useDeleteAttachment(Number(id));
  const tb_share = useToolbarIcon("square.and.arrow.up");
  const headerHeight = useHeaderHeight();
  const top = useIsPreview() ? 0 : headerHeight;

  if (!t)
    return (
      <View style={[styles.center, { backgroundColor: c.background }]}>
        {q.isPending ? (
          <OwlLoader />
        ) : (
          <Text style={{ color: c.muted }}>
            {q.error?.message ?? "Not found"}
          </Text>
        )}
      </View>
    );

  const credit = t.type === "credit";
  const rows: [string, string | null | undefined][] = [
    ["Payment method", t.account.name],
    ["Book", t.book?.name],
    ["Event", t.event?.name],
    ["Added by", t.agent?.name],
    [
      "Original",
      t.originalAmount && t.originalCurrency
        ? `${t.originalCurrency} ${(t.originalAmount / 100).toFixed(2)} @ ${t.fxRate}`
        : null,
    ],
  ];

  const tap = (fn: () => void) => () => {
    haptic("tap");
    fn();
  };
  const actions = {
    edit: () =>
      t.splitId
        ? router.push(`/bill?id=${t.splitId}`)
        : router.push({ pathname: "/add", params: { id: t.id } }),
    split:
      !guest && t.type === "debit" && !t.splitId && !t.sharedSplitId
        ? () => router.push(`/bill?fromTxn=${t.id}`)
        : null,
    duplicate: () => router.push({ pathname: "/add", params: { copy: t.id } }),
    share: () => router.push(`/share-card?txn=${t.id}`),
    copy: () => {
      copyText((t.amount / 100).toFixed(2));
      haptic("success");
    },
    remove: t.splitId
      ? null
      : () =>
          confirmDelete(t.id, (id) => {
            del.mutate(id);
            router.back();
          }),
  };

  return (
    <ScrollView
      style={{ backgroundColor: c.background }}
      contentContainerStyle={[
        styles.body,
        IOS ? { paddingTop: top + 8 } : null,
      ]}
      contentInsetAdjustmentBehavior={IOS ? "never" : "automatic"}
      scrollIndicatorInsets={IOS ? { top } : undefined}
    >
      <Stack.Screen
        options={{
          title: IOS ? "" : t.note || t.category.name,
          headerShown: true,
          headerLargeTitle: false,
          headerBackButtonDisplayMode: "minimal",
        }}
      />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon={tb_share}
          accessibilityLabel="Share"
          onPress={tap(actions.share)}
        />
        <Stack.Toolbar.Button onPress={tap(actions.edit)}>
          {t.splitId ? "Open bill" : "Edit"}
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <Morph id={txnMorph(t.id, "icon")}>
            <EntityIcon
              icon={t.category.icon}
              name={t.category.name}
              color={t.category.color ?? c.muted}
              size={56}
            />
          </Morph>
          <View style={styles.heroText}>
            <Morph id={txnMorph(t.id, "title")} style={styles.hug}>
              <Text style={[styles.title, { color: c.foreground }]}>
                {t.note || t.category.name}
              </Text>
            </Morph>
            <Morph id={txnMorph(t.id, "meta")} style={styles.hug}>
              <Text style={[styles.meta, { color: c.muted }]}>
                {formatDay(t.date)} · {t.category.name}
              </Text>
            </Morph>
          </View>
        </View>
        <Morph id={txnMorph(t.id, "amount")} style={styles.hug}>
          <Text
            style={[styles.amount, { color: credit ? c.income : c.expense }]}
            selectable
          >
            {formatSignedAmount(t.amount, t.type)}
          </Text>
        </Morph>
      </View>

      <View style={[styles.card, { backgroundColor: c.card }]}>
        {rows
          .filter(([, v]) => !!v)
          .map(([k, v], i) => (
            <View
              key={k}
              style={[
                styles.row,
                i > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: c.border,
                },
              ]}
            >
              <Text style={[styles.key, { color: c.muted }]}>{k}</Text>
              <Text style={[styles.value, { color: c.foreground }]}>{v}</Text>
            </View>
          ))}
      </View>

      {guest ? null : (
        <View style={styles.files}>
          <SectionLabel>BILLS & RECEIPTS</SectionLabel>
          <AttachmentStrip
            txnId={t.id}
            saved={files.data ?? []}
            loading={files.isPending && t.id > 0}
            local={pendingFiles.map((o) => ({
              key: o.opId,
              uri: o.uri,
              status: o.status,
            }))}
            onAdd={async (source) => {
              const uri = await attachFrom(source);
              if (uri) {
                queueAttachment(
                  t.id,
                  uri,
                  isLocalPdf(uri) ? localPdfName(uri) : "Photo",
                );
                haptic("success");
              }
            }}
            onCropSaved={
              canCrop ? (a) => void cropSavedPhoto(t.id, a) : undefined
            }
            onRemoveSaved={(a) => removeFile(a.id)}
          />
        </View>
      )}

      {t.splitId ? (
        <Text style={[styles.hint, { color: c.muted }]}>
          Your share of a split bill. Change the amount, people or category from
          the bill.
        </Text>
      ) : null}

      <RowCard>
        {actions.split ? (
          <ListRow
            first
            symbol="person.2"
            title="Split with people"
            onPress={actions.split}
          />
        ) : null}
        <ListRow
          first={!actions.split}
          symbol="plus.square.on.square"
          title="Duplicate"
          onPress={actions.duplicate}
        />
        <ListRow
          symbol="doc.on.doc"
          title="Copy amount"
          onPress={actions.copy}
        />
      </RowCard>
      {actions.remove ? (
        <RowCard>
          <ListRow
            first
            symbol="trash"
            title="Delete transaction"
            destructive
            onPress={actions.remove}
          />
        </RowCard>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  body: { padding: 20, gap: 20, paddingBottom: 60 },
  hero: { gap: 14, paddingTop: 4 },
  heroTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  heroText: { flex: 1, gap: 3 },
  hug: { alignSelf: "flex-start", maxWidth: "100%" },
  amount: { fontSize: 40, fontWeight: "700", fontVariant: ["tabular-nums"] },
  title: { fontSize: 22, fontWeight: "700" },
  meta: { fontSize: 15 },
  card: { borderRadius: 16, overflow: "hidden" },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  key: { fontSize: 15 },
  value: { fontSize: 15, fontWeight: "500", flexShrink: 1, textAlign: "right" },
  files: { gap: 8 },
  hint: { fontSize: 13, marginHorizontal: 4, marginTop: -8 },
});
