import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";

import { useFormFiles } from "@/components/add/add-attachments";
import { fromAmount, toAmount } from "@/lib/format";
import { useBooks } from "@/lib/manage";
import { useCreateAndPick } from "@/lib/pick-return";
import { useAccounts, useCategories } from "@/lib/queries";
import {
  type Frequency,
  useDeleteRule,
  useRecurring,
  useRuleStatus,
  useSaveRule,
} from "@/lib/recurring";
import { useSaveGuard } from "@/lib/save-guard";
import { useColors } from "@/lib/theme";
import { toYmd } from "@/lib/ymd";

import type { Reminder } from "./reminder-times";

export function useRecurringEdit() {
  const c = useColors();
  const id = Number(useLocalSearchParams<{ id?: string }>().id) || 0;
  const rules = useRecurring();
  const rule = rules.data?.find((r) => r.id === id);
  const copy = !!rule?.sharedFrom;
  const cats = useCategories();
  const accounts = useAccounts();
  const books = useBooks();
  const save = useSaveRule();
  const status = useRuleStatus();
  const remove = useDeleteRule();

  const [type, setType] = useState<"debit" | "credit">("debit");
  const [amount, setAmount] = useState("");
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [frequency, setFrequency] = useState<Frequency>("monthly");
  const [startDate, setStart] = useState(toYmd(new Date()));
  const [endDate, setEnd] = useState("");
  const [accountId, setAccountId] = useState<number | null>(null);
  const [bookId, setBookId] = useState<number | null>(null);
  const newAccount = useCreateAndPick("account", setAccountId);
  const newBook = useCreateAndPick("book", setBookId);
  const [note, setNote] = useState("");
  const [reminder, setReminder] = useState<Reminder>("default");
  const [daysBefore, setDaysBefore] = useState(1);
  const [time, setTime] = useState("09:00");
  const [cadence, setCadence] = useState<"daily" | "once">("once");
  const [filled, setFilled] = useState(false);
  const files = useFormFiles("recurring", "Document");

  if (rule && !filled) {
    setFilled(true);
    setType(rule.type);
    setAmount(fromAmount(rule.amount));
    setCategoryId(rule.categoryId);
    setFrequency(rule.frequency);
    setStart(rule.startDate);
    setEnd(rule.endDate ?? "");
    setAccountId(rule.accountId);
    setBookId(rule.bookId);
    setNote(rule.note ?? "");
    setReminder(rule.reminder);
    if (rule.reminderDaysBefore != null) setDaysBefore(rule.reminderDaysBefore);
    if (rule.reminderTime) setTime(rule.reminderTime.slice(0, 5));
    if (rule.reminderCadence) setCadence(rule.reminderCadence);
  }

  const options = useMemo(
    () =>
      [...(cats.data ?? [])]
        .filter((x) => x.type === type)
        .sort((a, b) => b.txnCount - a.txnCount),
    [cats.data, type],
  );
  if (categoryId && cats.data && !options.some((o) => o.id === categoryId))
    setCategoryId(null);

  const active = (accounts.data?.accounts ?? []).filter(
    (a) => a.status === "active" || a.id === accountId,
  );
  const activeBooks = (books.data ?? []).filter(
    (b) => b.status === "active" || b.id === bookId,
  );
  const defaultAccount = active.find((a) => a.defaultSince) ?? active[0];
  const defaultBook = activeBooks.find((b) => b.defaultSince) ?? activeBooks[0];

  const paise = toAmount(amount);
  const datesOk = !endDate || endDate >= startDate;
  const guard = useSaveGuard();
  const missing =
    paise <= 0
      ? guard.need("amount", "Add an amount")
      : !categoryId
        ? guard.need("category", "Pick a category", () => {})
        : !datesOk
          ? guard.need("dates", "It ends before it starts", () => {})
          : null;
  const tint = type === "credit" ? c.income : c.expense;
  const ended = rule?.status === "completed";
  const paused = rule?.status === "paused";
  const pastStart = !id && startDate < toYmd(new Date());

  const submit = () => {
    if ((id && !rule) || !guard.ok(missing) || !categoryId) return;
    const reminderFields = {
      reminder,
      ...(reminder === "custom"
        ? {
            reminderDaysBefore: daysBefore,
            reminderTime: time,
            reminderCadence: cadence,
          }
        : {}),
    };
    const filing = {
      categoryId,
      ...(accountId ? { accountId } : {}),
      ...(bookId ? { bookId } : {}),
    };
    save.mutate(
      copy
        ? { id, ...filing, ...reminderFields }
        : {
            id: id || undefined,
            type,
            amount: paise,
            frequency,
            ...(id && rule?.startDate === startDate ? {} : { startDate }),
            endDate: endDate || null,
            note: note.trim() || null,
            ...filing,
            ...reminderFields,
          },
      {
        onSuccess: (data) => {
          const ruleId = id || (data && "id" in data ? (data.id as number) : 0);
          if (ruleId) files.queue(ruleId);
          router.back();
        },
      },
    );
  };
  return {
    c,
    id,
    rule,
    copy,
    save,
    status,
    remove,
    type,
    setType,
    amount,
    setAmount,
    categoryId,
    setCategoryId,
    frequency,
    setFrequency,
    startDate,
    setStart,
    endDate,
    setEnd,
    accountId,
    setAccountId,
    bookId,
    setBookId,
    newAccount,
    newBook,
    note,
    setNote,
    reminder,
    setReminder,
    daysBefore,
    setDaysBefore,
    time,
    setTime,
    cadence,
    setCadence,
    files,
    options,
    active,
    activeBooks,
    defaultAccount,
    defaultBook,
    datesOk,
    guard,
    missing,
    tint,
    ended,
    paused,
    pastStart,
    submit,
  };
}

export type RecurringEditState = ReturnType<typeof useRecurringEdit>;
