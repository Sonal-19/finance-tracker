import { router } from "expo-router";
import { Text, TextInput, View } from "react-native";

import { AddAttachments } from "@/components/add/add-attachments";
import { CategoryPicker } from "@/components/category-picker";
import { Footnote, OptionalDateRow } from "@/components/form-rows";
import { DateField } from "@/components/native/date-field";
import { Segmented } from "@/components/native/segmented";
import { RecurringFiling } from "@/components/recurring/recurring-filing";
import { RecurringReminder } from "@/components/recurring/recurring-reminder";
import { RecurringRuleActions } from "@/components/recurring/recurring-rule-actions";
import { styles } from "@/components/recurring/styles";
import { useRecurringEdit } from "@/components/recurring/use-recurring-edit";
import { SheetHeader } from "@/components/sheet-header";
import { SheetScrollView } from "@/components/sheet-scroll";
import { Card, ListRow, RowCard, SectionLabel, ui } from "@/components/ui";
import { CURRENCY_SYMBOL, formatAmount } from "@/lib/format";
import { PHONE } from "@/lib/platform";
import { FREQUENCIES, nextLabel } from "@/lib/recurring";
import { fromYmd, toYmd } from "@/lib/ymd";

export default function RecurringEditSheet() {
  const state = useRecurringEdit();
  const {
    c,
    id,
    rule,
    copy,
    save,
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
    reminder,
    time,
    files,
    options,
    datesOk,
    guard,
    missing,
    tint,
    ended,
    pastStart,
    submit,
  } = state;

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
      <RecurringFiling {...state} />

      <SectionLabel>BILLS & DOCUMENTS</SectionLabel>
      <AddAttachments
        editId={id}
        photos={files.photos}
        setPhotos={files.setPhotos}
        owner="recurring"
      />

      <SectionLabel>REMIND ME</SectionLabel>
      <RecurringReminder {...state} />
      <Footnote>
        A notification on this {PHONE} and in your inbox, at 09:00 unless you
        pick a time.
      </Footnote>

      <RecurringRuleActions {...state} />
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
