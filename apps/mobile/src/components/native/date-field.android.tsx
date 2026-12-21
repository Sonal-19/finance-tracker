import { DatePickerDialog, TimePickerDialog } from "@expo/ui/jetpack-compose";
import { useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";

import { ThemedHost } from "@/components/native/themed-host";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

import type { DateFieldProps } from "./date-field";

const pad = (n: number) => String(n).padStart(2, "0");

/** Compose's date dialog speaks in UTC midnights; the app in local days. */
const toUtcIso = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T00:00:00.000Z`;
const fromUtc = (d: Date) =>
  new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12);
const utcDay = (d: Date) =>
  new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));

const dateLabel = (d: Date) =>
  d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const timeLabel = (d: Date) =>
  d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

/** A tonal chip with the value; tapping opens the Material 3 dialog. */
export function DateField(p: DateFieldProps) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        android_ripple={{ color: c.border }}
        accessibilityRole="button"
        accessibilityLabel={p.time ? "Time" : "Date"}
        style={[styles.chip, { backgroundColor: c.surface }]}
      >
        <Text style={[styles.text, { color: c.foreground }]}>
          {p.time ? timeLabel(p.value) : dateLabel(p.value)}
        </Text>
      </Pressable>
      {open ? (
        <ThemedHost style={styles.host}>
          {p.time ? (
            <TimePickerDialog
              initialDate={p.value.toISOString()}
              color={c.primary}
              onDateSelected={(d) => {
                close();
                haptic("select");
                const out = new Date(p.value);
                out.setHours(d.getHours(), d.getMinutes(), 0, 0);
                p.onChange(out);
              }}
              onDismissRequest={close}
            />
          ) : (
            <DatePickerDialog
              initialDate={toUtcIso(p.value)}
              color={c.primary}
              selectableDates={{
                ...(p.min ? { start: utcDay(p.min) } : {}),
                ...(p.max ? { end: utcDay(p.max) } : {}),
              }}
              onDateSelected={(d) => {
                close();
                haptic("select");
                p.onChange(fromUtc(d));
              }}
              onDismissRequest={close}
            />
          )}
        </ThemedHost>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  chip: {
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    overflow: "hidden",
  },
  text: { fontSize: 15, fontWeight: "500" },
  host: { position: "absolute", width: 0, height: 0 },
});
