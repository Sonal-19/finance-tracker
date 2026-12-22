import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";

import { AddAttachments, useFormFiles } from "@/components/add/add-attachments";
import { CategoryPicker } from "@/components/category-picker";
import { Footnote, OptionalDateRow, TextRow } from "@/components/form-rows";
import { DateField } from "@/components/native/date-field";
import { Segmented } from "@/components/native/segmented";
import { SheetScrollView } from "@/components/sheet-scroll";
import {
  Card,
  ListRow,
  MenuRow,
  RowCard,
  SectionLabel,
  SheetHeader,
  ui,
} from "@/components/ui";
import {
  CURRENCY_SYMBOL,
  formatAmount,
  fromAmount,
  toAmount,
} from "@/lib/format";
import { useBooks } from "@/lib/manage";
import { useCreateAndPick } from "@/lib/pick-return";
import { PHONE } from "@/lib/platform";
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
import { useSaveGuard } from "@/lib/save-guard";
import { useColors } from "@/lib/theme";
import { fromYmd, toYmd } from "@/lib/ymd";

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
  const newAccount = useCreateAndPick("account", setAccountId);
  const newBook = useCreateAndPick("book", setBookId);
  const [note, setNote] = useState("");
  const [reminder, setReminder] = useState<Reminder>("default");
  const [daysBefore, setDaysBefore] = useState(1);
  const [time, setTime] = useState("09:00");
  const [cadence, setCadence] = useState<"daily" | "once">("once");
  const [filled, setFilled] = useState(false);
  // The rule's own files (a lease, a plan): queued once it's saved.
  const files = useFormFiles("recurring", "Document");

  // Filled once, during render (not in an effect), when the rule is in.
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
  // A category of the other type is dropped when the type changes.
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

  return (
    <SheetScrollView
      style={{ backgroundColor: c.background }}
      contentContainerStyle={ui.sheet}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      contentInsetAdjustmentBehavior="automatic"
    >
      <SheetHeader
        title={id ? "Edit recurring" : "New recurring"}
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

      <Segmented
        style={styles.segment}
        value={type}
        options={
          [
            { value: "debit", label: "Expense" },
            { value: "credit", label: "Income" },
          ] as const
        }
        onChange={(v) => {
          if (copy || rule?.shares.length) return;
          setType(v as "debit" | "credit");
        }}
      />

      <View style={styles.amountRow}>
        <Text style={[styles.rupee, { color: tint }]}>{CURRENCY_SYMBOL}</Text>
        <TextInput
          ref={guard.ref("amount")}
          value={amount}
          onChangeText={(v) => setAmount(v.replace(/[^0-9.]/g, ""))}
          placeholder="0"
          placeholderTextColor={
            guard.error("amount", missing) ? c.expense : c.muted
          }
          keyboardType="decimal-pad"
          autoFocus={!id}
          editable={!copy}
          style={[styles.amount, { color: tint }]}
          accessibilityLabel="Amount in rupees"
        />
      </View>

      <Segmented
        style={styles.segment}
        value={frequency}
        options={FREQUENCIES}
        onChange={(v) => {
          if (copy) return;
          setFrequency(v);
        }}
      />

      {guard.error("category", missing) ? (
        <Text style={{ color: c.expense, fontSize: 13, marginHorizontal: 4 }}>
          {guard.error("category", missing)}
        </Text>
      ) : null}
      <CategoryPicker
        categories={options}
        value={categoryId}
        onChange={setCategoryId}
        createType={copy ? undefined : type}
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
            <DateField
              value={fromYmd(startDate)}
              onChange={(d) => {
                setStart(toYmd(d));
              }}
            />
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
            create={{
              label: "New payment method",
              onPress: () => newAccount(),
            }}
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
              create={{ label: "New book", onPress: () => newBook() }}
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

      <SectionLabel>BILLS & DOCUMENTS</SectionLabel>
      <AddAttachments
        editId={id}
        photos={files.photos}
        setPhotos={files.setPhotos}
        owner="recurring"
      />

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
              <DateField
                value={atTime(time)}
                time
                onChange={(d) => setTime(hhmm(d))}
              />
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
        A notification on this {PHONE} and in your inbox, at 09:00 unless you
        pick a time.
      </Footnote>

      {/* Actions as grouped rows, like the transaction screen. */}
      {rule && !ended ? (
        <RowCard>
          <ListRow
            first
            symbol={paused ? "play.circle.fill" : "pause.circle.fill"}
            title={paused ? "Resume" : "Pause"}
            onPress={() =>
              status.mutate(
                { id, status: paused ? "active" : "paused" },
                { onSuccess: () => router.back() },
              )
            }
          />
          {copy ? null : (
            <ListRow
              symbol="person.2.fill"
              title="Share"
              subtitle={
                rule.shares.length
                  ? `Shared with ${rule.shares.length} ${rule.shares.length === 1 ? "person" : "people"}`
                  : null
              }
              href
              onPress={() => router.push(`/recurring/share?id=${id}`)}
            />
          )}
        </RowCard>
      ) : null}
      {rule ? (
        <RowCard>
          <ListRow
            first
            symbol="trash"
            title="Delete"
            destructive
            onPress={() => remove(rule, () => router.back())}
          />
        </RowCard>
      ) : null}
    </SheetScrollView>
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
});
