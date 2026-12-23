import { previewShares, type SplitMethod } from "$/lib/utils/split-shares";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { type ComponentRef, useMemo, useRef, useState } from "react";
import {
  Alert,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { AddAttachments, useFormFiles } from "@/components/add/add-attachments";
import { ME, SplitSheet } from "@/components/bill/split-sheet";
import { NativeButton } from "@/components/native/button";
import { DateField } from "@/components/native/date-field";
import { SheetScrollView } from "@/components/sheet-scroll";
import { SymbolView } from "@/components/symbol";
import { Card, MenuRow, SheetHeader, ui } from "@/components/ui";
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
import { pressedStyle, rippleClip, useRipple } from "@/lib/press";
import { useCategories, useTransaction } from "@/lib/queries";
import { useIsGuest } from "@/lib/session";
import { usePeople, useSplitGroups } from "@/lib/split";
import { useColors } from "@/lib/theme";
import { fromYmd, toYmd } from "@/lib/ymd";

const keyOf = (personId: number | null) =>
  personId === null ? ME : String(personId);
const idOf = (key: string) => (key === ME ? null : Number(key));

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
  // Save stays tappable; a save with something missing marks it and puts
  // the cursor (or the split step) on it instead of a dead grey ✓.
  const [tried, setTried] = useState(false);
  const amountRef = useRef<ComponentRef<typeof TextInput>>(null);
  const whatRef = useRef<ComponentRef<typeof TextInput>>(null);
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
  const [splitOpen, setSplitOpen] = useState(false);
  const newCategory = useCreateAndPick("category", (id) => {
    haptic("success");
    setCategoryId(id);
  });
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
  // From someone's page: they come first, next to you.
  const pinnedId = Number(p.personId) || 0;
  const choices = [...(groupId && group ? group.members : people)].sort(
    (a, b) => Number(b.id === pinnedId) - Number(a.id === pinnedId),
  );
  const others = who.filter((k) => k !== ME);

  const toggle = (k: string) =>
    setWho((w) => (w.includes(k) ? w.filter((x) => x !== k) : [...w, k]));

  // Someone else paid: you must be in it. You paid: someone else must be.
  const whoOk = payer === ME ? others.length > 0 : who.includes(ME);
  const missing =
    paise <= 0
      ? "amount"
      : !description.trim()
        ? "what"
        : !whoOk || preview.error
          ? "who"
          : null;

  const methodLabel =
    method === "equal"
      ? "Equally"
      : method === "exact"
        ? "By amount"
        : method === "percent"
          ? "By %"
          : "By shares";
  const whoText = who.length ? who.map(nameOf).join(", ") : "Choose people";
  const hint = preview.error
    ? preview.error
    : payer !== ME && !who.includes(ME)
      ? `Add yourself: ${nameOf(payer)} paid`
      : paise > 0 && who.includes(ME)
        ? `Your share ${formatAmount(preview.amounts[ME] ?? 0)}`
        : null;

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
    if (saving) return;
    if (missing) {
      haptic("warning");
      setTried(true);
      // After the ✓ press has settled, or the focus doesn't move.
      if (missing === "amount")
        setTimeout(() => amountRef.current?.focus(), 80);
      else if (missing === "what")
        setTimeout(() => whatRef.current?.focus(), 80);
      else {
        Keyboard.dismiss();
        setSplitOpen(true);
      }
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
        canSave={!saving}
        saving={saving}
        onSave={() => void submit()}
      />
      <View style={styles.amountRow}>
        <Text style={[styles.rupee, { color: c.foreground }]}>
          {CURRENCY_SYMBOL}
        </Text>
        <TextInput
          ref={amountRef}
          value={total}
          onChangeText={(v) => setTotal(v.replace(/[^0-9.]/g, ""))}
          placeholder="0"
          placeholderTextColor={tried && paise <= 0 ? c.expense : c.muted}
          keyboardType="decimal-pad"
          autoFocus={!editId && !fromTxn}
          style={[styles.amount, { color: c.foreground }]}
          accessibilityLabel="Amount"
        />
      </View>
      <View style={{ gap: 6 }}>
        <TextInput
          ref={whatRef}
          value={description}
          onChangeText={setDescription}
          placeholder="What was it for?"
          placeholderTextColor={c.muted}
          maxLength={120}
          returnKeyType="done"
          style={[
            styles.what,
            {
              color: c.foreground,
              backgroundColor: c.card,
              borderColor:
                tried && !description.trim() ? c.expense : "transparent",
            },
          ]}
          accessibilityLabel="What for"
          accessibilityHint={
            tried && !description.trim() ? "Needed to save the bill" : undefined
          }
        />
        {tried && !description.trim() ? (
          <Text style={[styles.need, { color: c.expense }]}>
            Add what it was for
          </Text>
        ) : null}
      </View>

      <Card>
        <MenuRow
          label="Paid by"
          value={payer}
          options={[
            { value: ME, label: "You" },
            ...choices.map((x) => ({ value: String(x.id), label: x.name })),
          ]}
          onChange={(k) => {
            setPayer(k);
            // Someone else paid: you're in it, and so are they.
            if (k !== ME)
              setWho((w) => [
                ...new Set([...w, ...(w.includes(ME) ? [] : [ME]), k]),
              ]);
          }}
        />
        <View style={[styles.line, { backgroundColor: c.border }]} />
        <Pressable
          android_ripple={ripple}
          onPress={() => {
            haptic("tap");
            Keyboard.dismiss();
            setSplitOpen(true);
          }}
          style={({ pressed }) => [
            styles.splitRow,
            rippleClip,
            pressedStyle(pressed, 0.6),
          ]}
          accessibilityRole="button"
          accessibilityLabel={`Split ${methodLabel} between ${whoText}. Change`}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: c.foreground, fontSize: 16 }}>
              Split {methodLabel.toLowerCase()}
            </Text>
            <Text
              style={{
                color: others.length ? c.muted : c.primary,
                fontSize: 14,
              }}
              numberOfLines={1}
            >
              {others.length ? whoText : "Choose people"}
            </Text>
          </View>
          <SymbolView name="chevron.right" size={14} tintColor={c.muted} />
        </Pressable>
      </Card>
      {hint ? (
        <Text
          style={[styles.hint, { color: preview.error ? c.expense : c.muted }]}
        >
          {hint}
        </Text>
      ) : null}

      <Card>
        {groups.length && !editId ? (
          <>
            <MenuRow
              label="Group"
              value={String(groupId ?? "")}
              options={[
                { value: "", label: "None" },
                ...groups.map((g) => ({ value: String(g.id), label: g.name })),
              ]}
              onChange={(v) => {
                setFilled(false);
                setGroupId(Number(v) || null);
              }}
            />
            <View style={[styles.line, { backgroundColor: c.border }]} />
          </>
        ) : null}
        <MenuRow
          label="Category"
          value={String(categoryId ?? "")}
          options={[
            { value: "", label: "Auto" },
            ...cats.map((x) => ({ value: String(x.id), label: x.name })),
          ]}
          onChange={(v) => setCategoryId(Number(v) || null)}
          create={{
            label: "New category",
            onPress: () => newCategory({ type: "debit" }),
          }}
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

      {guest ? null : (
        <AddAttachments
          editId={editId}
          photos={files.photos}
          setPhotos={files.setPhotos}
          owner="split"
        />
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

      <SplitSheet
        open={splitOpen}
        onClose={() => setSplitOpen(false)}
        people={choices}
        pinnedId={pinnedId}
        chosen={who}
        onToggle={toggle}
        method={method}
        onMethod={(m) => {
          setMethod(m);
          setValues({});
        }}
        values={values}
        onValue={(k, v) => setValues((s) => ({ ...s, [k]: v }))}
        amounts={paise > 0 ? preview.amounts : {}}
        error={paise > 0 ? preview.error : null}
        note={
          paise > 0
            ? `${formatAmount(paise)} paid by ${nameOf(payer)}`
            : "Enter the amount to see each share"
        }
        // Someone new: add them without leaving the bill; they're ticked.
        onAdd={groupId ? undefined : newPerson}
      />
    </SheetScrollView>
  );
}

const styles = StyleSheet.create({
  amountRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 4,
  },
  rupee: { fontSize: 40, fontWeight: "600", marginRight: 4 },
  amount: {
    fontSize: 56,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    minWidth: 80,
    textAlign: "center",
  },
  what: { borderRadius: 14, padding: 16, fontSize: 17, borderWidth: 1.5 },
  need: { fontSize: 13, marginHorizontal: 16 },
  line: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  splitRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  hint: { fontSize: 13, marginTop: -6, marginHorizontal: 16 },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
});
