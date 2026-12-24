import { Host, Toggle } from "@expo/ui/swift-ui";
import { labelsHidden, tint } from "@expo/ui/swift-ui/modifiers";
import { View } from "react-native";

import { IN_SCROLL } from "@/components/native/in-scroll";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

/**
 * The system switch: SwiftUI Toggle on iOS (React Native's Switch draws off
 * centre on current iOS), Material 3 Switch on Android (`switch.android.tsx`).
 */
export type NativeSwitchProps = {
  value: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
};

export function NativeSwitch(props: NativeSwitchProps) {
  const c = useColors();
  return (
    <View accessibilityLabel={props.accessibilityLabel}>
      <Host {...IN_SCROLL} matchContents>
        <Toggle
          isOn={props.value}
          onIsOnChange={(v) => {
            if (props.disabled) return;
            haptic("select");
            props.onChange(v);
          }}
          modifiers={[labelsHidden(), tint(c.primary)]}
        />
      </Host>
    </View>
  );
}
