import { DatePicker, Host } from "@expo/ui/swift-ui";
import { datePickerStyle } from "@expo/ui/swift-ui/modifiers";

import { IN_SCROLL } from "@/components/native/in-scroll";
import { haptic } from "@/lib/haptics";

/**
 * A compact date (or time) field: SwiftUI's compact DatePicker on iOS, a
 * tonal chip opening the Material 3 date/time dialog on Android
 * (`date-field.android.tsx`). Same props on both.
 */
export type DateFieldProps = {
  value: Date;
  onChange: (d: Date) => void;
  /** Hours and minutes instead of a day. */
  time?: boolean;
  min?: Date;
  max?: Date;
};

export function DateField(p: DateFieldProps) {
  return (
    <Host {...IN_SCROLL} matchContents>
      <DatePicker
        selection={p.value}
        range={{
          ...(p.min ? { start: p.min } : {}),
          ...(p.max ? { end: p.max } : {}),
        }}
        displayedComponents={[p.time ? "hourAndMinute" : "date"]}
        onDateChange={(d) => {
          haptic("select");
          p.onChange(d);
        }}
        modifiers={[datePickerStyle("compact")]}
      />
    </Host>
  );
}
