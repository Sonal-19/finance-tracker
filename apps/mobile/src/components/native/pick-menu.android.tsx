import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuPopup,
  SelectableDropdownMenuItem,
  Text,
} from "@expo/ui/jetpack-compose";
import { useState } from "react";
import { Pressable, View } from "react-native";

import {
  selectedItemColors,
  ThemedHost,
} from "@/components/native/themed-host";
import { SymbolView } from "@/components/symbol";
import { useColors } from "@/lib/theme";

import type { PickMenuProps } from "./pick-menu";

/**
 * Material 3 dropdown anchored to an icon button. The button is a plain
 * Pressable (ripple, Material Symbol); the popup is Compose.
 */
export function PickMenu<T extends string>(p: PickMenuProps<T>) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const selected = selectedItemColors(c);
  const close = () => setOpen(false);
  return (
    <View style={[{ width: p.size, height: p.size }, p.style]}>
      {/* Under the button: on top, the Compose view swallowed the tap. */}
      <ThemedHost
        pointerEvents="none"
        style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }}
      >
        <DropdownMenuPopup expanded={open} onDismissRequest={close}>
          <DropdownMenuGroup>
            {p.options?.map((o) => (
              <SelectableDropdownMenuItem
                colors={selected}
                key={o.value}
                selected={o.value === p.value}
                onClick={() => {
                  close();
                  p.onChange?.(o.value);
                }}
              >
                <SelectableDropdownMenuItem.Text>
                  <Text>{o.label}</Text>
                </SelectableDropdownMenuItem.Text>
              </SelectableDropdownMenuItem>
            ))}
            {p.actions?.map((a) => (
              <DropdownMenuItem
                key={a.label}
                elementColors={
                  a.destructive ? { textColor: c.destructive } : undefined
                }
                onClick={() => {
                  close();
                  a.onPress();
                }}
              >
                <DropdownMenuItem.Text>
                  <Text>{a.label}</Text>
                </DropdownMenuItem.Text>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuPopup>
      </ThemedHost>
      <Pressable
        onPress={() => setOpen(true)}
        android_ripple={{ borderless: true, radius: p.size / 2 }}
        accessibilityRole="button"
        accessibilityLabel={p.label}
        style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
      >
        <SymbolView
          name={{ ios: p.icon.ios, android: p.icon.android }}
          size={(p.iconSize ?? 19) + 3}
          tintColor={p.color}
        />
      </Pressable>
    </View>
  );
}
