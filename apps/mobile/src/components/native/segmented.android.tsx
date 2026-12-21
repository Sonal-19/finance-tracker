import {
  SegmentedButton,
  SingleChoiceSegmentedButtonRow,
  Text,
} from "@expo/ui/jetpack-compose";
import { fillMaxWidth } from "@expo/ui/jetpack-compose/modifiers";

import { ThemedHost } from "@/components/native/themed-host";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

import type { SegmentedProps } from "./segmented";

/** Material 3 single-choice segmented buttons, in the app's colours. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  style,
}: SegmentedProps<T>) {
  const c = useColors();
  return (
    <ThemedHost
      style={[{ minHeight: 40 }, style]}
      matchContents={{ vertical: true }}
    >
      <SingleChoiceSegmentedButtonRow modifiers={[fillMaxWidth()]}>
        {options.map((o) => (
          <SegmentedButton
            key={o.value}
            selected={o.value === value}
            onClick={() => {
              if (o.value !== value) haptic("select");
              onChange(o.value);
            }}
            colors={{
              activeContainerColor: c.primary,
              activeContentColor: c.onPrimary,
              activeBorderColor: c.primary,
              inactiveContainerColor: c.card,
              inactiveContentColor: c.foreground,
              inactiveBorderColor: c.border,
            }}
          >
            <SegmentedButton.Label>
              <Text maxLines={1}>{o.label}</Text>
            </SegmentedButton.Label>
          </SegmentedButton>
        ))}
      </SingleChoiceSegmentedButtonRow>
    </ThemedHost>
  );
}
