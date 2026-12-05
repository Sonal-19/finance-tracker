import {
  Host,
  SegmentedButton,
  SingleChoiceSegmentedButtonRow,
  Text,
} from "@expo/ui/jetpack-compose";
import { fillMaxWidth } from "@expo/ui/jetpack-compose/modifiers";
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
    <Host style={[{ minHeight: 40 }, style]} matchContents={{ vertical: true }}>
      <SingleChoiceSegmentedButtonRow modifiers={[fillMaxWidth()]}>
        {options.map((o) => (
          <SegmentedButton
            key={o.value}
            selected={o.value === value}
            onClick={() => onChange(o.value)}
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
    </Host>
  );
}
