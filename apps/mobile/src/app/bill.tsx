import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { AddAttachments, useFormFiles } from "@/components/add/add-attachments";
import { GroupPicker, ME, PeoplePicker } from "@/components/bill/who-pickers";
import { CategoryPicker } from "@/components/category-picker";
import { NativeButton } from "@/components/native/button";
import { DateField } from "@/components/native/date-field";
import { Segmented } from "@/components/native/segmented";
import { SheetScrollView } from "@/components/sheet-scroll";
import { Card, Field, SectionLabel, SheetHeader, ui } from "@/components/ui";
import { api, call } from "@/lib/api";
import {
  CURRENCY_SYMBOL,
  formatAmount,
  fromAmount,
  toAmount,
} from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { queueSplit, type SplitBody } from "@/lib/outbox";
import { useCreateAndPick } from "@/lib/pick-return";
import { rippleClip, useRipple } from "@/lib/press";
import { useCategories, useTransaction } from "@/lib/queries";
import { useIsGuest } from "@/lib/session";
import { usePeople, useSplitGroups } from "@/lib/split";
import { useColors } from "@/lib/theme";
import { fromYmd, toYmd } from "@/lib/ymd";
import { previewShares, type SplitMethod } from "$/lib/utils/split-shares";

const keyOf = (personId: number | null) =>
  personId === null ? ME : String(personId);
const idOf = (key: string) => (key === ME ? null : Number(key));

const METHODS: { value: SplitMethod; label: string }[] = [
  { value: "equal", label: "Equally" },
  { value: "exact", label: CURRENCY_SYMBOL },
  { value: "percent", label: "%" },
  { value: "shares", label: "Shares" },
];

/**
 * Add (or edit) a bill shared with people. A new bill is queued in the
 * outbox (works offline); editing or deleting needs a connection.
 * Params: `personId` / `groupId` to start with them, `id` to edit,
 * `fromTxn` to split an expense already recorded (it becomes the bill, and
 * its files move to your share). Files picked here are the bill's own
 * (`owner="split"`), queued after it.
 */
export default function BillScreen() {
  const c = useColors();
  const ripple = useRipple();
  const qc = useQueryClient();
  const p = useLocalSearchParams<{
    personId?: string;
    groupId?: string;
    id?: string;
    fromTxn?: string;
  }>();
  const editId = Number(p.id) || 0;
  const fromTxn = editId ? 0 : Number(p.fromTxn) || 0;
  const source = useTransaction(fromTxn);
  const people = usePeople().data ?? [];
  const groups = useSplitGroups().data ?? [];
  const cats = (useCategories().data ?? []).filter((x) => x.type === "debit");
  const existing = useQuery({
    queryKey: ["splits", editId],
    queryFn: () => call(api.splits({ id: editId }).get()),
    enabled: editId > 0,
  });

  const [description, setDescription] = useState("");
  const [total, setTotal] = useState("");
  const [date, setDate] = useState(toYmd(new Date()));
  const [groupId, setGroupId] = useState<number | null>(
    Number(p.groupId) || null,
  );
  const [who, setWho] = useState<string[]>(() =>
    p.personId ? [ME, String(Number(p.personId))] : [ME],
  );
  const [payer, setPayer] = useState(ME);
  const [method, setMethod] = useState<SplitMethod>("equal");
  const [values, setValues] = useState<Record<string, string>>({});
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const guest = useIsGuest();
  // Files picked here: queued after the bill on Save, else dropped.
  const files = useFormFiles("split", "Bill photo");
  const newPerson = useCreateAndPick("person", (id) =>
    setWho((w) => (w.includes(String(id)) ? w : [...w, String(id)])),
  );
  // Filled once from what arrives (adjusted during render, not in an
  // effect). Picking a group again re-fills its members.
  const [filled, setFilled] = useState(false);
  const [fromFilled, setFromFilled] = useState(false);

  // A group bill starts with all its members.
  const group = groups.find((g) => g.id === groupId);
  if (group && !filled && !editId) {
    setFilled(true);
    setWho([ME, ...group.members.map((m) => String(m.id))]);
  }

  // Split an expense: start from what was recorded.
  const t = source.data;
  if (t && !fromFilled) {
    setFromFilled(true);
    setDescription(t.note || t.category.name);
    setTotal(fromAmount(t.amount));
    setDate(t.date);
    setCategoryId(t.category.id);
  }

  // Edit: fill once from the saved bill.
  const s = existing.data;
  if (s && !filled) {
    setFilled(true);
    setDescription(s.description);
    setTotal(fromAmount(s.total));
    setDate(s.date);
    setGroupId(s.group?.id ?? null);
    setWho(s.shares.map((x) => keyOf(x.personId)));
    setPayer(s.paidBy ? String(s.paidBy.id) : ME);
    setMethod(s.method);
    setCategoryId(s.category?.id ?? null);
    if (s.method !== "equal")
      setValues(
        Object.fromEntries(
          s.shares.map((x) => [
            keyOf(x.personId),
            s.method === "exact" ? fromAmount(x.amount) : String(x.value ?? ""),
          ]),
        ),
      );
  }

  const paise = toAmount(total);
  const shareValue = (k: string) =>
    method === "exact"
      ? toAmount(values[k] ?? "")
      : Number(values[k] ?? 0) || 0;
  const preview = useMemo(
    () =>
      previewShares(
        paise,
        method,
        who.map((k) => ({ key: k, value: shareValue(k) })),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [paise, method, who, values],
  );

  const nameOf = (k: string) =>
    k === ME
      ? "You"
      : (people.find((x) => String(x.id) === k)?.name ?? "Someone");
  const choices = groupId && group ? group.members : people;

  const toggle = (k: string) => {
    setWho((w) => (w.includes(k) ? w.filter((x) => x !== k) : [...w, k]));
    if (payer === k) setPayer(ME);
  };

  const canSave =
    description.trim().length > 0 &&
    paise > 0 &&
    who.length > 1 &&
    !preview.error &&
    !saving;

  const body = (): SplitBody => ({
    ...(fromTxn ? { fromTransactionId: fromTxn } : {}),
    description: description.trim(),
    total: paise,
    date,
    groupId,
    paidByPersonId: idOf(payer),
    method,
    participants: who.map((k) => ({
      personId: idOf(k),
      ...(method === "equal" ? {} : { value: shareValue(k) }),
    })),
    categoryId,
  });

  const submit = async () => {
    if (!canSave) {
      haptic("warning");
      return;
    }
    if (!editId) {
      files.queue(queueSplit(body()));
      haptic("success");
      router.back();
      return;
    }
    setSaving(true);
    try {
      await call(
        api.splits({ id: editId }).put({
          ...body(),
          baseUpdatedAt: existing.data
            ? String(existing.data.updatedAt)
            : undefined,
          editedAt: new Date().toISOString(),
        }),
      );
      files.queue(editId);
      haptic("success");
      await Promise.all(
        ["people", "split-groups", "splits", "transactions", "chat"].map((k) =>
          qc.invalidateQueries({ queryKey: [k] }),
        ),
      );
      router.back();
    } catch (e) {
      haptic("error");
      Alert.alert("Couldn't save", (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const remove = () => {
    haptic("warning");
    Alert.alert("Delete this bill?", "It's removed for everyone on it.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await call(api.splits({ id: editId }).delete());
            haptic("success");
            await Promise.all(
              ["people", "split-groups", "splits", "transactions", "chat"].map(
                (k) => qc.invalidateQueries({ queryKey: [k] }),
              ),
            );
            router.back();
          } catch (e) {
            Alert.alert("Couldn't delete", (e as Error).message);
          }
        },
      },
    ]);
  };

  const chip = (k: string, label: string, on: boolean, onPress: () => void) => (
    <Pressable
      android_ripple={ripple}
      key={k}
      onPress={onPress}
      style={[
        rippleClip,
        styles.chip,
        {
          backgroundColor: on ? c.primary : c.card,
          borderColor: on ? "transparent" : c.border,
        },
      ]}
    >
      <Text
        style={{
          color: on ? c.onPrimary : c.foreground,
          fontSize: 15,
          fontWeight: "500",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );

  return (
    <SheetScrollView
      style={{ backgroundColor: c.background }}
      contentContainerStyle={ui.sheet}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentInsetAdjustmentBehavior="automatic"
      keyboardDismissMode="interactive"
    >
      <SheetHeader
        title={editId ? "Edit bill" : fromTxn ? "Split expense" : "New bill"}
        canSave={canSave}
        saving={saving}
        onSave={() => void submit()}
      />
      <Card>
        <Field
          label="WHAT FOR"
          value={description}
          onChangeText={setDescription}
          placeholder="Dinner, cab, groceries…"
          maxLength={120}
          autoFocus={!editId}
        />
        <View style={[styles.line, { backgroundColor: c.border }]} />
        <Field
          label={`TOTAL (${CURRENCY_SYMBOL})`}
          value={total}
          onChangeText={(v) => setTotal(v.replace(/[^0-9.]/g, ""))}
          placeholder="0"
          keyboardType="decimal-pad"
        />
        <View style={[styles.line, { backgroundColor: c.border }]} />
        <View style={styles.dateRow}>
          <Text style={{ color: c.foreground, fontSize: 16 }}>Date</Text>
          <DateField
            value={fromYmd(date)}
            max={new Date()}
            onChange={(d) => setDate(toYmd(d))}
          />
        </View>
      </Card>

      {groups.length && !editId ? (
        <>
          <SectionLabel>GROUP</SectionLabel>
          <GroupPicker
            groups={groups}
            value={groupId}
            onChange={(id) => {
              setFilled(false);
              setGroupId(id);
            }}
          />
        </>
      ) : null}

      <SectionLabel>SPLIT BETWEEN</SectionLabel>
      <PeoplePicker
        people={choices}
        chosen={who}
        onToggle={toggle}
        // Someone new: add them without leaving the bill; they're ticked.
        onAdd={groupId ? undefined : newPerson}
      />

      <SectionLabel>PAID BY</SectionLabel>
      <View style={styles.chips}>
        {who.map((k) =>
          chip(k, nameOf(k), payer === k, () => {
            haptic("select");
            setPayer(k);
          }),
        )}
      </View>

      <SectionLabel>HOW</SectionLabel>
      <Segmented
        style={{ width: "100%", height: 36 }}
        value={method}
        options={METHODS}
        onChange={(v) => {
          setMethod(v);
          setValues({});
        }}
      />

      <Card>
        {who.map((k, i) => (
          <View
            key={k}
            style={[
              styles.share,
              i > 0 && {
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: c.border,
              },
            ]}
          >
            <Text style={{ flex: 1, color: c.foreground, fontSize: 16 }}>
              {nameOf(k)}
            </Text>
            {method !== "equal" ? (
              <TextInput
                value={values[k] ?? ""}
                onChangeText={(v) =>
                  setValues((s) => ({ ...s, [k]: v.replace(/[^0-9.]/g, "") }))
                }
                placeholder={
                  method === "exact"
                    ? `${CURRENCY_SYMBOL}0`
                    : method === "percent"
                      ? "0%"
                      : "1"
                }
                placeholderTextColor={c.muted}
                keyboardType="decimal-pad"
                style={[
                  styles.value,
                  { color: c.foreground, borderColor: c.border },
                ]}
              />
            ) : null}
            <Text
              style={{
                color: c.muted,
                fontSize: 15,
                minWidth: 90,
                textAlign: "right",
                fontVariant: ["tabular-nums"],
              }}
            >
              {formatAmount(preview.amounts[k] ?? 0)}
            </Text>
          </View>
        ))}
      </Card>
      {preview.error ? (
        <Text style={{ color: c.expense, fontSize: 14 }}>{preview.error}</Text>
      ) : null}
      {who.length < 2 ? (
        <Text style={{ color: c.muted, fontSize: 14 }}>
          Pick at least one other person.
        </Text>
      ) : null}

      <SectionLabel>CATEGORY (YOUR SHARE)</SectionLabel>
      <CategoryPicker
        categories={cats}
        value={categoryId}
        onChange={setCategoryId}
        autoLabel="Auto"
        createType="debit"
      />

      {guest ? null : (
        <>
          <SectionLabel>BILLS & RECEIPTS</SectionLabel>
          <AddAttachments
            editId={editId}
            photos={files.photos}
            setPhotos={files.setPhotos}
            owner="split"
          />
        </>
      )}

      {editId ? (
        <NativeButton
          wide
          variant="plain"
          destructive
          label="Delete bill"
          onPress={remove}
        />
      ) : null}
    </SheetScrollView>
  );
}

const styles = StyleSheet.create({
  line: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  share: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  value: {
    width: 80,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 16,
    textAlign: "right",
  },
});
