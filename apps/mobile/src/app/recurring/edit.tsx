import { DatePicker, Host, Picker, Text as SText } from "@expo/ui/swift-ui";
import { datePickerStyle, pickerStyle, tag } from "@expo/ui/swift-ui/modifiers";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { CategoryPicker } from "@/components/category-picker";
import {
  Footnote,
  fromYmd,
  OptionalDateRow,
  TextRow,
  toYmd,
} from "@/components/form-rows";
import { Card, MenuRow, SectionLabel, SheetHeader, ui } from "@/components/ui";
import {
  CURRENCY_SYMBOL,
  formatAmount,
  fromAmount,
  toAmount,
} from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useBooks } from "@/lib/manage";
import { useAccounts, useCategories } from "@/lib/queries";
import {
  FREQUENCIES,
  type Frequency,
  nextLabel,
  useDeleteRule,
  useRecurring,
  useRuleStatus,
  useSaveRule,
} from "@/lib/recurring";
import { useColors } from "@/lib/theme";

type Reminder = "default" | "custom" | "off";
const DAYS = [0, 1, 2, 3, 5, 7, 10, 14, 30];
const dayLabel = (d: number) =>
  d === 0 ? "On the day" : d === 1 ? "1 day before" : `${d} days before`;

const hhmm = (d: Date) =>
  `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const atTime = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  const d = new Date();
  d.setHours(h ?? 9, m ?? 0, 0, 0);
  return d;
};

/**
 * New / edit a recurring entry. A copy someone shared with you keeps their
 * amount, schedule and label: only where it's filed and its reminder are
 * yours.
 */
export default function RecurringEditSheet() {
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
  const [note, setNote] = useState("");
  const [reminder, setReminder] = useState<Reminder>("default");
  const [daysBefore, setDaysBefore] = useState(1);
  const [time, setTime] = useState("09:00");
  const [cadence, setCadence] = useState<"daily" | "once">("once");
  const filled = useRef(false);

  useEffect(() => {
    if (!rule || filled.current) return;
    filled.current = true;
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
  }, [rule]);

  const options = useMemo(
    () =>
      [...(cats.data ?? [])]
        .filter((x) => x.type === type)
        .sort((a, b) => b.txnCount - a.txnCount),
    [cats.data, type],
  );
  useEffect(() => {
    if (categoryId && cats.data && !options.some((o) => o.id === categoryId))
      setCategoryId(null);
  }, [options, categoryId, cats.data]);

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
  const canSave = paise > 0 && !!categoryId && datesOk && (!id || !!rule);
  const tint = type === "credit" ? c.income : c.expense;
  const ended = rule?.status === "completed";
  const paused = rule?.status === "paused";
  const pastStart = !id && startDate < toYmd(new Date());

  const submit = () => {
    if (!canSave || !categoryId) {
      haptic("warning");
      return;
    }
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
      { onSuccess: () => router.back() },
    );
  };

  return (
    <ScrollView
      style={{ backgroundColor: c.background }}
      contentContainerStyle={ui.sheet}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      contentInsetAdjustmentBehavior="automatic"
    >
      <SheetHeader
        title={id ? "Edit recurring" : "New recurring"}
        canSave={canSave}
        saving={save.isPending}
        onSave={submit}
      />

      {copy && rule?.sharedFrom ? (
        <Footnote>
          Shared by {rule.sharedFrom.ownerName}: the amount, schedule and label
          follow theirs ({formatAmount(rule.sharedFrom.ownerAmount)} in all).
          Where it's filed and your reminder are yours.
        </Footnote>
      ) : null}

      <Host style={styles.segment}>
        <Picker
          selection={type}
          onSelectionChange={(v) => {
            if (copy || rule?.shares.length) return;
            haptic("select");
            setType(v as "debit" | "credit");
          }}
          modifiers={[pickerStyle("segmented")]}
        >
          <SText modifiers={[tag("debit")]}>Expense</SText>
          <SText modifiers={[tag("credit")]}>Income</SText>
        </Picker>
      </Host>

      <View style={styles.amountRow}>
        <Text style={[styles.rupee, { color: tint }]}>{CURRENCY_SYMBOL}</Text>
        <TextInput
          value={amount}
          onChangeText={(v) => setAmount(v.replace(/[^0-9.]/g, ""))}
          placeholder="0"
          placeholderTextColor={c.muted}
          keyboardType="decimal-pad"
          autoFocus={!id}
          editable={!copy}
          style={[styles.amount, { color: tint }]}
          accessibilityLabel="Amount in rupees"
        />
      </View>

      <Host style={styles.segment}>
        <Picker
          selection={frequency}
          onSelectionChange={(v) => {
            if (copy) return;
            haptic("select");
            setFrequency(v as Frequency);
          }}
          modifiers={[pickerStyle("segmented")]}
        >
          {FREQUENCIES.map((f) => (
            <SText key={f.value} modifiers={[tag(f.value)]}>
              {f.label}
            </SText>
          ))}
        </Picker>
      </Host>

      <CategoryPicker
        categories={options}
        value={categoryId}
        onChange={setCategoryId}
      />

      <SectionLabel>SCHEDULE</SectionLabel>
      <Card>
        <View style={styles.formRow}>
          <Text style={{ color: copy ? c.muted : c.foreground, fontSize: 16 }}>
            {id ? "Starts" : "First on"}
          </Text>
          {copy ? (
            <Text style={{ color: c.muted, fontSize: 16 }}>{startDate}</Text>
          ) : (
            <Host matchContents>
              <DatePicker
                selection={fromYmd(startDate)}
                displayedComponents={["date"]}
                onDateChange={(d) => {
                  haptic("select");
                  setStart(toYmd(d));
                }}
                modifiers={[datePickerStyle("compact")]}
              />
            </Host>
          )}
        </View>
        {copy ? null : (
          <OptionalDateRow
            label="Ends"
            value={endDate}
            min={startDate}
            start={startDate}
            onChange={setEnd}
          />
        )}
      </Card>
      <Footnote error={!datesOk}>
        {!datesOk
          ? "The end date is before the start date."
          : pastStart
            ? "Starting in the past: the entries already due are added when you save."
            : rule && !ended
              ? `Next: ${nextLabel(rule.nextRunDate)}. ${
                  FREQUENCIES.find((f) => f.value === frequency)?.every
                }${endDate ? ` until ${endDate}` : ""}.`
              : `${FREQUENCIES.find((f) => f.value === frequency)?.every}, from the date above.`}
      </Footnote>

      <SectionLabel>DETAILS</SectionLabel>
      <Card>
        {active.length > 1 ? (
          <MenuRow
            label={type === "credit" ? "Received in" : "Paid with"}
            value={String(accountId ?? defaultAccount?.id ?? "")}
            options={active.map((a) => ({
              value: String(a.id),
              label: a.name,
            }))}
            onChange={(v) => setAccountId(Number(v))}
          />
        ) : null}
        {activeBooks.length > 1 ? (
          <View style={[styles.sep, { borderTopColor: c.border }]}>
            <MenuRow
              label="Book"
              value={String(bookId ?? defaultBook?.id ?? "")}
              options={activeBooks.map((b) => ({
                value: String(b.id),
                label: b.name,
              }))}
              onChange={(v) => setBookId(Number(v))}
            />
          </View>
        ) : null}
        <TextRow
          first={active.length <= 1 && activeBooks.length <= 1}
          label="Label"
          value={note}
          onChangeText={setNote}
          placeholder="Rent, Netflix…"
          maxLength={500}
          editable={!copy}
        />
      </Card>

      <SectionLabel>REMIND ME</SectionLabel>
      <Card>
        <MenuRow
          label="Reminder"
          value={reminder}
          options={[
            { value: "default", label: "3, 2 and 1 days before" },
            { value: "custom", label: "Custom" },
            { value: "off", label: "Off" },
          ]}
          onChange={(v) => setReminder(v as Reminder)}
        />
        {reminder === "custom" ? (
          <>
            <View style={[styles.sep, { borderTopColor: c.border }]}>
              <MenuRow
                label="When"
                value={String(daysBefore)}
                options={DAYS.map((d) => ({
                  value: String(d),
                  label: dayLabel(d),
                }))}
                onChange={(v) => setDaysBefore(Number(v))}
              />
            </View>
            <View
              style={[styles.formRow, styles.sep, { borderTopColor: c.border }]}
            >
              <Text style={{ color: c.foreground, fontSize: 16 }}>At</Text>
              <Host matchContents>
                <DatePicker
                  selection={atTime(time)}
                  displayedComponents={["hourAndMinute"]}
                  onDateChange={(d) => setTime(hhmm(d))}
                  modifiers={[datePickerStyle("compact")]}
                />
              </Host>
            </View>
            {daysBefore > 0 ? (
              <View style={[styles.sep, { borderTopColor: c.border }]}>
                <MenuRow
                  label="Repeat"
                  value={cadence}
                  options={[
                    { value: "once", label: "Just once" },
                    { value: "daily", label: "Every day until then" },
                  ]}
                  onChange={(v) => setCadence(v as "daily" | "once")}
                />
              </View>
            ) : null}
          </>
        ) : null}
      </Card>
      <Footnote>
        A notification on this iPhone and in your inbox, at 09:00 unless you
        pick a time.
      </Footnote>

      {rule ? (
        <View style={styles.actions}>
          {ended ? null : (
            <Action
              label={paused ? "Resume" : "Pause"}
              color={c.primary}
              onPress={() =>
                status.mutate(
                  { id, status: paused ? "active" : "paused" },
                  { onSuccess: () => router.back() },
                )
              }
            />
          )}
          {copy || ended ? null : (
            <Action
              label={rule.shares.length ? "Sharing" : "Share"}
              color={c.primary}
              onPress={() => router.push(`/recurring/share?id=${id}`)}
            />
          )}
          <Action
            label="Delete"
            color={c.destructive}
            onPress={() => remove(rule, () => router.back())}
          />
        </View>
      ) : null}
    </ScrollView>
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
      <Text style={{ color: props.color, fontSize: 15, fontWeight: "600" }}>
        {props.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  segment: { width: "100%", height: 36 },
  amountRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
  },
  rupee: { fontSize: 36, fontWeight: "600", marginRight: 4 },
  amount: {
    fontSize: 48,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    minWidth: 80,
    textAlign: "center",
  },
  formRow: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sep: { borderTopWidth: StyleSheet.hairlineWidth },
  actions: { flexDirection: "row", gap: 10, marginTop: 8 },
  action: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
});
