import { previewShares, type SplitMethod } from "$/lib/utils/split-shares";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { type ComponentRef, useMemo, useRef, useState } from "react";
import { Alert, Keyboard, TextInput } from "react-native";

import { useFormFiles } from "@/components/add/add-attachments";
import { ME } from "@/components/bill/split-choices";
import { api, call } from "@/lib/api";
import { formatAmount, fromAmount, toAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { queueSplit, type SplitBody } from "@/lib/outbox";
import { useCreateAndPick } from "@/lib/pick-return";
import { useRipple } from "@/lib/press";
import { useCategories, useTransaction } from "@/lib/queries";
import { useIsGuest } from "@/lib/session";
import { usePeople, useSplitGroups } from "@/lib/split";
import { useColors } from "@/lib/theme";
import { toYmd } from "@/lib/ymd";

const keyOf = (personId: number | null) =>
  personId === null ? ME : String(personId);

const idOf = (key: string) => (key === ME ? null : Number(key));

export function useBill() {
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
  const files = useFormFiles("split", "Bill photo");
  const newPerson = useCreateAndPick("person", (id) =>
    setWho((w) => (w.includes(String(id)) ? w : [...w, String(id)])),
  );
  const [filled, setFilled] = useState(false);
  const [fromFilled, setFromFilled] = useState(false);

  const group = groups.find((g) => g.id === groupId);
  if (group && !filled && !editId) {
    setFilled(true);
    setWho([ME, ...group.members.map((m) => String(m.id))]);
  }

  const t = source.data;
  if (t && !fromFilled) {
    setFromFilled(true);
    setDescription(t.note || t.category.name);
    setTotal(fromAmount(t.amount));
    setDate(t.date);
    setCategoryId(t.category.id);
  }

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
  const pinnedId = Number(p.personId) || 0;
  const choices = [...(groupId && group ? group.members : people)].sort(
    (a, b) => Number(b.id === pinnedId) - Number(a.id === pinnedId),
  );
  const others = who.filter((k) => k !== ME);

  const toggle = (k: string) =>
    setWho((w) => (w.includes(k) ? w.filter((x) => x !== k) : [...w, k]));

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
  return {
    c,
    ripple,
    editId,
    fromTxn,
    groups,
    cats,
    description,
    setDescription,
    tried,
    amountRef,
    whatRef,
    total,
    setTotal,
    date,
    setDate,
    groupId,
    setGroupId,
    who,
    setWho,
    payer,
    setPayer,
    method,
    setMethod,
    values,
    setValues,
    categoryId,
    setCategoryId,
    saving,
    splitOpen,
    setSplitOpen,
    newCategory,
    guest,
    files,
    newPerson,
    setFilled,
    s,
    paise,
    preview,
    nameOf,
    pinnedId,
    choices,
    others,
    toggle,
    methodLabel,
    whoText,
    hint,
    submit,
    remove,
  };
}

export type BillState = ReturnType<typeof useBill>;
