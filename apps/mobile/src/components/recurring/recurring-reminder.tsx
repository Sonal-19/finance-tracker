import { Text, View } from "react-native";

import { DateField } from "@/components/native/date-field";
import { Card, MenuRow } from "@/components/ui";

import { atTime, dayLabel, DAYS, hhmm, type Reminder } from "./reminder-times";
import { styles } from "./styles";
import type { RecurringEditState } from "./use-recurring-edit";

export function RecurringReminder({
  reminder,
  setReminder,
  c,
  daysBefore,
  setDaysBefore,
  time,
  setTime,
  cadence,
  setCadence,
}: Pick<
  RecurringEditState,
  | "reminder"
  | "setReminder"
  | "c"
  | "daysBefore"
  | "setDaysBefore"
  | "time"
  | "setTime"
  | "cadence"
  | "setCadence"
>) {
  return (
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
  );
}
