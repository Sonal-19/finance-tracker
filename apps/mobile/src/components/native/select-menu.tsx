import { Host, Picker, Text } from "@expo/ui/swift-ui";
import { pickerStyle, tag, tint } from "@expo/ui/swift-ui/modifiers";

import { IN_SCROLL } from "@/components/native/in-scroll";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

/**
 * The current choice as a button that opens a pick-one menu: SwiftUI's menu
 * Picker on iOS, a Material 3 dropdown on Android (`select-menu.android.tsx`).
 */
export type SelectMenuProps = {
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
};

export function SelectMenu(props: SelectMenuProps) {
  const c = useColors();
  return (
    <Host {...IN_SCROLL} matchContents>
      <Picker
        selection={props.value}
        onSelectionChange={(v) => {
          haptic("select");
          props.onChange(String(v));
        }}
        modifiers={[pickerStyle("menu"), tint(c.primary)]}
      >
        {props.options.map((o) => (
          <Text key={o.value} modifiers={[tag(o.value)]}>
            {o.label}
          </Text>
        ))}
      </Picker>
    </Host>
  );
}
