import { Switch } from "@expo/ui/jetpack-compose";
import { View } from "react-native";

import { ThemedHost } from "@/components/native/themed-host";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

import type { NativeSwitchProps } from "./switch";

/** Material 3 switch in the app's (or the wallpaper's) colours. */
export function NativeSwitch(props: NativeSwitchProps) {
  const c = useColors();
  return (
    <View accessibilityLabel={props.accessibilityLabel}>
      <ThemedHost matchContents>
        <Switch
          value={props.value}
          enabled={!props.disabled}
          onCheckedChange={(v) => {
            haptic("select");
            props.onChange(v);
          }}
          colors={{
            checkedTrackColor: c.primary,
            checkedThumbColor: c.onPrimary,
            checkedBorderColor: c.primary,
            uncheckedTrackColor: c.surface,
            uncheckedThumbColor: c.muted,
            uncheckedBorderColor: c.muted,
          }}
        />
      </ThemedHost>
    </View>
  );
}
