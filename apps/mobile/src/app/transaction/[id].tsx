import { router, Stack, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { AttachmentStrip } from "@/components/attachment-strip";
import { OwlLoader } from "@/components/owl";
import { EntityIcon, SectionLabel } from "@/components/ui";
import { confirmDelete } from "@/lib/actions";
import {
  pickAttachment,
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

/** One transaction; also what a long press previews from the lists. */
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
    ["Category", t.category.name],
    ["Payment method", t.account.name],
    ["Date", formatDay(t.date)],
    ["Book", t.book?.name],
    ["Event", t.event?.name],
    [
      "Original",
      t.originalAmount && t.originalCurrency
        ? `${t.originalCurrency} ${(t.originalAmount / 100).toFixed(2)} @ ${t.fxRate}`
        : null,
    ],
  ];

  const actions: Actions = {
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
      contentContainerStyle={styles.body}
      contentInsetAdjustmentBehavior="automatic"
    >
      <Stack.Screen
        options={{
          title: t.note || t.category.name,
          headerShown: true,
          headerLargeTitle: false,
          headerBackButtonDisplayMode: "minimal",
        }}
      />
      {IOS ? <IosToolbars t={t} actions={actions} /> : null}
      <View style={styles.hero}>
        <EntityIcon
          icon={t.category.icon}
          color={t.category.color ?? c.border}
          size={64}
        />
        <Text
          style={[styles.amount, { color: credit ? c.income : c.expense }]}
          selectable
        >
          {formatSignedAmount(t.amount, t.type)}
        </Text>
        <Text style={[styles.title, { color: c.foreground }]}>
          {t.note || t.category.name}
        </Text>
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
          <SectionLabel>
            {files.data?.length || pendingFiles.length
              ? `BILLS & RECEIPTS · ${(files.data?.length ?? 0) + pendingFiles.length}`
              : "BILLS & RECEIPTS"}
          </SectionLabel>
          <AttachmentStrip
            txnId={t.id}
            saved={files.data ?? []}
            loading={files.isPending && t.id > 0}
            local={pendingFiles.map((o) => ({
              key: o.opId,
              uri: o.uri,
              status: o.status,
            }))}
            onAdd={async () => {
              const uri = await pickAttachment();
              if (uri) {
                queueAttachment(t.id, uri, "Photo");
                haptic("success");
              }
            }}
            onCropSaved={
              canCrop ? (a) => void cropSavedPhoto(t.id, a) : undefined
            }
            onLongPressSaved={(a) => removeFile(a.id)}
          />
        </View>
      )}

      {t.splitId ? (
        <Text style={[styles.hint, { color: c.muted }]}>
          Your share of a split bill. Change the amount, people or category from
          the bill.
        </Text>
      ) : null}

      {IOS ? null : (
        <View style={styles.actions}>
          <Action
            label={t.splitId ? "Open bill" : "Edit"}
            color={c.primary}
            onPress={actions.edit}
          />
          {actions.split ? (
            <Action label="Split" color={c.primary} onPress={actions.split} />
          ) : null}
          <Action
            label="Duplicate"
            color={c.primary}
            onPress={actions.duplicate}
          />
          <Action label="Share" color={c.primary} onPress={actions.share} />
          <Action
            label="Copy amount"
            color={c.primary}
            onPress={actions.copy}
          />
          {actions.remove ? (
            <Action
              label="Delete"
              color={c.destructive}
              onPress={actions.remove}
            />
          ) : null}
        </View>
      )}
    </ScrollView>
  );
}

type Actions = {
  edit: () => void;
  split: (() => void) | null;
  duplicate: () => void;
  share: () => void;
  copy: () => void;
  remove: (() => void) | null;
};

/**
 * iPhone: the system's bars instead of a button grid. Nav bar: Edit (or
 * "Open bill" for a split share) and a ••• menu (Duplicate, Copy amount);
 * bottom glass toolbar: Share · Split, Delete on its own at the far side.
 */
function IosToolbars({
  t,
  actions,
}: {
  t: { splitId: number | null };
  actions: Actions;
}) {
  const c = useColors();
  const tap = (fn: () => void) => () => {
    haptic("tap");
    fn();
  };
  return (
    <>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu icon="ellipsis" accessibilityLabel="More">
          <Stack.Toolbar.MenuAction
            icon="plus.square.on.square"
            onPress={actions.duplicate}
          >
            Duplicate
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="doc.on.doc" onPress={actions.copy}>
            Copy amount
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
        <Stack.Toolbar.Button onPress={tap(actions.edit)}>
          {t.splitId ? "Open bill" : "Edit"}
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Stack.Toolbar>
        <Stack.Toolbar.Button
          icon="square.and.arrow.up"
          accessibilityLabel="Share"
          tintColor={c.primary}
          onPress={tap(actions.share)}
        />
        {actions.split ? (
          <Stack.Toolbar.Button
            icon="person.2"
            accessibilityLabel="Split"
            tintColor={c.primary}
            onPress={tap(actions.split)}
          />
        ) : null}
        <Stack.Toolbar.Spacer />
        {actions.remove ? (
          <Stack.Toolbar.Button
            icon="trash"
            accessibilityLabel="Delete"
            tintColor={c.destructive}
            onPress={actions.remove}
          />
        ) : null}
      </Stack.Toolbar>
    </>
  );
}

function Action(props: { label: string; color: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => {
        haptic("tap");
        props.onPress();
      }}
      style={({ pressed }) => [
        styles.action,
        { backgroundColor: c.card, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <Text style={[styles.actionText, { color: props.color }]}>
        {props.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  // iPhone: room for the bottom toolbar.
  body: { padding: 20, gap: 20, paddingBottom: IOS ? 110 : 60 },
  hero: { alignItems: "center", gap: 8, paddingVertical: 12 },
  amount: { fontSize: 40, fontWeight: "700", fontVariant: ["tabular-nums"] },
  title: { fontSize: 17, fontWeight: "500" },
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
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  files: { gap: 8 },
  hint: { fontSize: 13, marginHorizontal: 4, marginTop: -8 },
  action: {
    flexGrow: 1,
    flexBasis: "30%",
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  actionText: { fontSize: 15, fontWeight: "600" },
});
