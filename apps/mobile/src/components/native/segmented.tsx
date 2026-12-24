import { Host, Picker, Text } from "@expo/ui/swift-ui";
import { pickerStyle, tag } from "@expo/ui/swift-ui/modifiers";
import type { StyleProp, ViewStyle } from "react-native";

import { IN_SCROLL } from "@/components/native/in-scroll";
import { haptic } from "@/lib/haptics";

/**
 * A segmented control: SwiftUI's segmented Picker on iOS, Material 3
 * segmented buttons on Android (`segmented.android.tsx`). Same props on both.
 */
export type SegmentedProps<T extends string> = {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
};

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  style,
}: SegmentedProps<T>) {
  return (
    <Host {...IN_SCROLL} style={style}>
      <Picker
        selection={value}
        onSelectionChange={(v) => {
          haptic("select");
          onChange(v as T);
        }}
        modifiers={[pickerStyle("segmented")]}
      >
        {options.map((o) => (
          <Text key={o.value} modifiers={[tag(o.value)]}>
            {o.label}
          </Text>
        ))}
      </Picker>
    </Host>
  );
}
