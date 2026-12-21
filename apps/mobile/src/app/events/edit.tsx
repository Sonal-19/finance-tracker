import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";

import { DateField } from "@/components/native/date-field";
import { NativeSwitch } from "@/components/native/switch";
import { SheetScrollView } from "@/components/sheet-scroll";
import {
  Card,
  ColorPicker,
  EntityIcon,
  Field,
  IconPicker,
  SectionLabel,
  SheetHeader,
  ui,
} from "@/components/ui";
import { useDeleteEvent, useEvents, useSaveEvent } from "@/lib/events";
import { CURRENCY_SYMBOL, fromAmount, toAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { EVENT_ICONS } from "@/lib/icons";
import { useRipple } from "@/lib/press";
import { useSaveGuard } from "@/lib/save-guard";
import { useColors } from "@/lib/theme";
import { fromYmd, toYmd } from "@/lib/ymd";

/** New or edit (`?id=`) event: name, dates, optional budget, and whether
 * it's running now (new entries are tagged to it). */
export default function EditEvent() {
  const c = useColors();
  const iconRipple = useRipple({ borderless: true });
  const id = Number(useLocalSearchParams<{ id?: string }>().id) || 0;
  const existing = useEvents().data?.find((e) => e.id === id);
  const save = useSaveEvent();
  const remove = useDeleteEvent();

  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [icon, setIcon] = useState("party-popper");
  const [color, setColor] = useState("#db2777");
  const [start, setStart] = useState(toYmd(new Date()));
  const [end, setEnd] = useState<string | null>(null);
  const [budget, setBudget] = useState("");
  const [active, setActive] = useState(true);
  const filled = useRef(false);

  useEffect(() => {
    if (!existing || filled.current) return;
    filled.current = true;
    setName(existing.name);
    setNote(existing.note ?? "");
    setIcon(existing.icon);
    setColor(existing.color);
    setStart(existing.startDate ?? toYmd(new Date()));
    setEnd(existing.endDate);
    setBudget(existing.budget ? fromAmount(existing.budget) : "");
    setActive(!!existing.activeSince);
  }, [existing]);

  const endBeforeStart = !!end && end < start;
  const guard = useSaveGuard();
  const missing = !name.trim()
    ? guard.need("name", "Add a name")
    : endBeforeStart
      ? guard.need("end", "It ends before it starts", () => {})
      : null;
  const submit = () => {
    if (!guard.ok(missing)) return;
    const paise = toAmount(budget);
    save.mutate(
      {
        id: id || undefined,
        name: name.trim(),
        note: note.trim() || null,
        icon,
        color,
        startDate: start,
        endDate: end,
        budget: paise > 0 ? paise : null,
        activation: active ? "active" : "inactive",
      },
      { onSuccess: () => router.back() },
    );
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
        title={id ? "Edit event" : "New event"}
        saving={save.isPending}
        onSave={submit}
      />
      <View style={{ alignItems: "center", paddingVertical: 4 }}>
        <EntityIcon icon={icon} color={color} size={64} />
      </View>
      <Card>
        <Field
          ref={guard.ref("name")}
          label="NAME"
          error={guard.error("name", missing)}
          value={name}
          onChangeText={setName}
          placeholder="Goa trip, Diwali, Riya's wedding…"
          maxLength={60}
          autoFocus={!id}
        />
        <View style={[styles.line, { backgroundColor: c.border }]} />
        <Field
          label={`BUDGET (${CURRENCY_SYMBOL})`}
          value={budget}
          onChangeText={(v) => setBudget(v.replace(/[^0-9.]/g, ""))}
          placeholder="Optional"
          keyboardType="decimal-pad"
        />
        <View style={[styles.line, { backgroundColor: c.border }]} />
        <Field
          label="NOTE"
          value={note}
          onChangeText={setNote}
          placeholder="Optional"
          maxLength={300}
        />
      </Card>

      <Card>
        <View style={styles.row}>
          <Text style={{ color: c.foreground, fontSize: 16 }}>Starts</Text>
          <DateField
            value={fromYmd(start)}
            onChange={(d) => {
              setStart(toYmd(d));
            }}
          />
        </View>
        <View style={[styles.line, { backgroundColor: c.border }]} />
        <View style={styles.row}>
          <Text style={{ color: c.foreground, fontSize: 16 }}>Has an end</Text>
          <NativeSwitch
            value={end !== null}
            onChange={(v) => {
              haptic("select");
              setEnd(v ? start : null);
            }}
          />
        </View>
        {end !== null ? (
          <>
            <View style={[styles.line, { backgroundColor: c.border }]} />
            <View style={styles.row}>
              <Text
                style={{
                  color: endBeforeStart ? c.expense : c.foreground,
                  fontSize: 16,
                }}
              >
                Ends
              </Text>
              <DateField
                value={fromYmd(end)}
                onChange={(d) => {
                  setEnd(toYmd(d));
                }}
              />
            </View>
          </>
        ) : null}
      </Card>

      <Card>
        <View style={styles.row}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: c.foreground, fontSize: 16 }}>
              Happening now
            </Text>
            <Text style={{ color: c.muted, fontSize: 13 }}>
              New entries are tagged to it and it shows on Home until it ends.
              Only one event runs at a time.
            </Text>
          </View>
          <NativeSwitch
            value={active}
            onChange={(v) => {
              haptic("select");
              setActive(v);
            }}
          />
        </View>
      </Card>

      <SectionLabel>ICON</SectionLabel>
      <IconPicker
        value={icon}
        color={color}
        icons={EVENT_ICONS}
        onChange={setIcon}
      />
      <SectionLabel>COLOUR</SectionLabel>
      <ColorPicker value={color} onChange={setColor} />

      {id ? (
        <Pressable
          android_ripple={iconRipple}
          onPress={() => {
            haptic("warning");
            Alert.alert(
              `Delete ${existing?.name ?? "this event"}?`,
              "Its transactions are kept, just untagged.",
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Delete",
                  style: "destructive",
                  onPress: () =>
                    remove.mutate(id, { onSuccess: () => router.back() }),
                },
              ],
            );
          }}
          style={{ padding: 8 }}
        >
          <Text style={{ color: c.expense, fontSize: 16, textAlign: "center" }}>
            Delete event
          </Text>
        </Pressable>
      ) : null}
    </SheetScrollView>
  );
}

const styles = StyleSheet.create({
  line: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 50,
  },
});
