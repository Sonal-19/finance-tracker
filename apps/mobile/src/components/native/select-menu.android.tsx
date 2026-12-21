import {
  DropdownMenuGroup,
  DropdownMenuPopup,
  SelectableDropdownMenuItem,
  Text,
} from "@expo/ui/jetpack-compose";
import { useState } from "react";
import { Pressable, StyleSheet, Text as RNText, View } from "react-native";

import {
  selectedItemColors,
  ThemedHost,
} from "@/components/native/themed-host";
import { SymbolView } from "@/components/symbol";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

import type { SelectMenuProps } from "./select-menu";

/** The choice with a ▾, opening a Material 3 dropdown anchored to it. */
export function SelectMenu(props: SelectMenuProps) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const selected = selectedItemColors(c);
  const close = () => setOpen(false);
  const label =
    props.options.find((o) => o.value === props.value)?.label ?? "Choose";
  return (
    <View>
      {/* Under the button: a native Compose view ignores pointerEvents
          "none", so on top it swallowed the tap and the menu never opened.
          It only anchors the popup to the button's frame. */}
      <ThemedHost pointerEvents="none" style={StyleSheet.absoluteFill}>
        <DropdownMenuPopup expanded={open} onDismissRequest={close}>
          <DropdownMenuGroup>
            {props.options.map((o) => (
              <SelectableDropdownMenuItem
                colors={selected}
                key={o.value}
                selected={o.value === props.value}
                onClick={() => {
                  close();
                  haptic("select");
                  props.onChange(o.value);
                }}
              >
                <SelectableDropdownMenuItem.Text>
                  <Text>{o.label}</Text>
                </SelectableDropdownMenuItem.Text>
              </SelectableDropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuPopup>
      </ThemedHost>
      <Pressable
        onPress={() => setOpen(true)}
        android_ripple={{ color: c.border }}
        accessibilityRole="button"
        style={styles.button}
      >
        <RNText style={[styles.text, { color: c.primary }]} numberOfLines={1}>
          {label}
        </RNText>
        <SymbolView name="chevron.down" size={18} tintColor={c.primary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 8,
    paddingLeft: 12,
    paddingRight: 6,
    borderRadius: 8,
    overflow: "hidden",
    maxWidth: 220,
  },
  text: { fontSize: 16, fontWeight: "500" },
});
