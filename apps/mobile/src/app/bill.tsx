import { DatePicker, Host, Picker, Text as SText } from "@expo/ui/swift-ui";
import { datePickerStyle, pickerStyle, tag } from "@expo/ui/swift-ui/modifiers";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { CategoryPicker } from "@/components/category-picker";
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
import { useCategories, useTransaction } from "@/lib/queries";
import { usePeople, useSplitGroups } from "@/lib/split";
import { useColors } from "@/lib/theme";
import { previewShares, type SplitMethod } from "$/lib/utils/split-shares";

const ME = "me";
const keyOf = (personId: number | null) =>
  personId === null ? ME : String(personId);
const idOf = (key: string) => (key === ME ? null : Number(key));

const toYmd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fromYmd = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y ?? 2000, (m ?? 1) - 1, d ?? 1, 12);
};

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
 * its files move to your share).
 */
export default function BillScreen() {
  const c = useColors();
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
  const filled = useRef(false);

  // A group bill starts with all its members.
  const group = groups.find((g) => g.id === groupId);
  useEffect(() => {
    if (!group || filled.current || editId) return;
    filled.current = true;
    setWho([ME, ...group.members.map((m) => String(m.id))]);
  }, [group, editId]);

  // Split an expense: start from what was recorded.
  const fromFilled = useRef(false);
  useEffect(() => {
    const t = source.data;
    if (!t || fromFilled.current) return;
    fromFilled.current = true;
    setDescription(t.note || t.category.name);
    setTotal(fromAmount(t.amount));
    setDate(t.date);
    setCategoryId(t.category.id);
  }, [source.data]);

  // Edit: fill once from the saved bill.
  useEffect(() => {
    const s = existing.data;
    if (!s || filled.current) return;
    filled.current = true;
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
  }, [existing.data]);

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
    haptic("select");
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
      queueSplit(body());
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
      key={k}
      onPress={onPress}
      style={[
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
    <ScrollView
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
          <Host matchContents>
            <DatePicker
              selection={fromYmd(date)}
              range={{ end: new Date() }}
              displayedComponents={["date"]}
              onDateChange={(d) => setDate(toYmd(d))}
              modifiers={[datePickerStyle("compact")]}
            />
          </Host>
        </View>
      </Card>

      {groups.length && !editId ? (
        <>
          <SectionLabel>GROUP</SectionLabel>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.row}
          >
            {chip("none", "No group", groupId === null, () => {
              setGroupId(null);
              filled.current = false;
            })}
            {groups.map((g) =>
              chip(String(g.id), g.name, groupId === g.id, () => {
                haptic("select");
                filled.current = false;
                setGroupId(g.id);
              }),
            )}
          </ScrollView>
        </>
      ) : null}

      <SectionLabel>SPLIT BETWEEN</SectionLabel>
      <View style={styles.chips}>
        {chip(ME, "You", who.includes(ME), () => toggle(ME))}
        {choices.map((x) =>
          chip(String(x.id), x.name, who.includes(String(x.id)), () =>
            toggle(String(x.id)),
          ),
        )}
      </View>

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
      <Host style={{ width: "100%", height: 36 }}>
        <Picker
          selection={method}
          onSelectionChange={(v) => {
            haptic("select");
            setMethod(v as SplitMethod);
            setValues({});
          }}
          modifiers={[pickerStyle("segmented")]}
        >
          {METHODS.map((m) => (
            <SText key={m.value} modifiers={[tag(m.value)]}>
              {m.label}
            </SText>
          ))}
        </Picker>
      </Host>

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
      />

      {editId ? (
        <Pressable onPress={remove} style={{ padding: 12 }}>
          <Text style={{ color: c.expense, fontSize: 16, textAlign: "center" }}>
            Delete bill
          </Text>
        </Pressable>
      ) : null}
    </ScrollView>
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
  row: { gap: 8 },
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
