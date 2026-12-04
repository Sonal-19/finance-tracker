import { DatePicker, Host } from "@expo/ui/swift-ui";
import { datePickerStyle } from "@expo/ui/swift-ui/modifiers";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  AreaRow,
  Footnote,
  fromYmd,
  TextRow,
  toYmd,
} from "@/components/form-rows";
import { Card, MenuRow, SectionLabel, SheetHeader, ui } from "@/components/ui";
import { haptic } from "@/lib/haptics";
import {
  REPEATS,
  type Repeat,
  useDeleteReminder,
  useReminderStatus,
  useReminders,
  useSaveReminder,
  whenLabel,
} from "@/lib/reminders";
import { useColors } from "@/lib/theme";

const hhmm = (d: Date) =>
  `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const at = (date: string, time: string) => {
  const d = fromYmd(date);
  const [h, m] = time.split(":").map(Number);
  d.setHours(h ?? 9, m ?? 0, 0, 0);
  return d;
};

/** New / edit one of your own reminders (a notification at a date and
 * time, once or repeating). */
export default function ReminderEditSheet() {
  const c = useColors();
  const id = Number(useLocalSearchParams<{ id?: string }>().id) || 0;
  const list = useReminders();
  const existing = list.data?.find((r) => r.id === id);
  const save = useSaveReminder();
  const status = useReminderStatus();
  const remove = useDeleteReminder();

  // A new one starts in an hour, on the hour.
  const start = new Date(Date.now() + 3600_000);
  start.setMinutes(0, 0, 0);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(toYmd(start));
  const [time, setTime] = useState(hhmm(start));
  const [repeat, setRepeat] = useState<Repeat>("once");
  const filled = useRef(false);

  useEffect(() => {
    if (!existing || filled.current) return;
    filled.current = true;
    setTitle(existing.title);
    setNote(existing.note ?? "");
    setDate(existing.date);
    setTime(existing.time.slice(0, 5));
    setRepeat(existing.repeat);
  }, [existing]);

  const when = at(date, time);
  const past = repeat === "once" && when.getTime() <= Date.now();
  const canSave = title.trim().length > 0 && !past && (!id || !!existing);

  const submit = () => {
    if (!canSave) return;
    save.mutate(
      {
        id: id || undefined,
        title: title.trim(),
        note: note.trim() || null,
        date,
        time,
        repeat,
        // Editing a finished one brings it back.
        ...(existing?.status === "done" ? { status: "active" as const } : {}),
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
        title={id ? "Edit reminder" : "New reminder"}
        canSave={canSave}
        saving={save.isPending}
        onSave={submit}
      />
      <Card>
        <TextRow
          first
          label="Title"
          value={title}
          onChangeText={setTitle}
          placeholder="Pay the electricity bill"
          maxLength={120}
          autoFocus={!id}
          style={{ textAlign: "left" }}
        />
        <AreaRow
          label="NOTE"
          value={note}
          onChangeText={setNote}
          placeholder="Optional"
          maxLength={500}
        />
      </Card>

      <SectionLabel>WHEN</SectionLabel>
      <Card>
        <View style={styles.row}>
          <Text style={{ color: c.foreground, fontSize: 16 }}>Date</Text>
          <Host matchContents>
            <DatePicker
              selection={fromYmd(date)}
              displayedComponents={["date"]}
              onDateChange={(d) => {
                haptic("select");
                setDate(toYmd(d));
              }}
              modifiers={[datePickerStyle("compact")]}
            />
          </Host>
        </View>
        <View style={[styles.row, styles.sep, { borderTopColor: c.border }]}>
          <Text style={{ color: c.foreground, fontSize: 16 }}>Time</Text>
          <Host matchContents>
            <DatePicker
              selection={when}
              displayedComponents={["hourAndMinute"]}
              onDateChange={(d) => setTime(hhmm(d))}
              modifiers={[datePickerStyle("compact")]}
            />
          </Host>
        </View>
        <View style={[styles.sep, { borderTopColor: c.border }]}>
          <MenuRow
            label="Repeat"
            value={repeat}
            options={REPEATS}
            onChange={(v) => setRepeat(v as Repeat)}
          />
        </View>
      </Card>
      <Footnote error={past}>
        {past
          ? "That time has passed. Pick a later one or make it repeat."
          : `Goes off ${whenLabel(when)} as a notification on this iPhone and in your inbox.`}
      </Footnote>

      {existing ? (
        <View style={styles.actions}>
          {existing.status === "done" ? null : (
            <Action
              label={existing.status === "paused" ? "Resume" : "Pause"}
              color={c.primary}
              onPress={() =>
                status.mutate(
                  {
                    id,
                    status: existing.status === "paused" ? "active" : "paused",
                  },
                  { onSuccess: () => router.back() },
                )
              }
            />
          )}
          <Action
            label="Delete"
            color={c.destructive}
            onPress={() => remove(id, () => router.back())}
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
  row: {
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
