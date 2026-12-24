import { DatePicker, Host } from "@expo/ui/swift-ui";
import { datePickerStyle } from "@expo/ui/swift-ui/modifiers";

import { IN_SCROLL } from "@/components/native/in-scroll";
import { haptic } from "@/lib/haptics";

export type DateFieldProps = {
  value: Date;
  onChange: (d: Date) => void;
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
