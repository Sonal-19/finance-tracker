import { Button, Host, Menu, Picker, Text } from "@expo/ui/swift-ui";
import {
  font,
  frame,
  labelStyle,
  tag,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import type { SFSymbol, SymbolViewProps } from "expo-symbols";
import type { ColorValue, StyleProp, ViewStyle } from "react-native";

import { IN_SCROLL } from "@/components/native/in-scroll";

export type AndroidSymbol = NonNullable<
  Extract<SymbolViewProps["name"], { android?: unknown }>["android"]
>;

export type PickMenuProps<T extends string> = {
  icon: { ios: SFSymbol; android: AndroidSymbol };
  label: string;
  title?: string;
  value?: T;
  options?: readonly { value: T; label: string }[];
  onChange?: (value: T) => void;
  actions?: readonly {
    label: string;
    icon?: { ios: SFSymbol; android: AndroidSymbol };
    destructive?: boolean;
    onPress: () => void;
  }[];
  color: ColorValue;
  size: number;
  iconSize?: number;
  style?: StyleProp<ViewStyle>;
};

export function PickMenu<T extends string>(p: PickMenuProps<T>) {
  return (
    <Host {...IN_SCROLL} style={[{ width: p.size, height: p.size }, p.style]}>
      <Menu
        label={p.label}
        systemImage={p.icon.ios}
        modifiers={[
          labelStyle("iconOnly"),
          tint(p.color),
          font({ size: p.iconSize ?? 19, weight: "semibold" }),
          frame({ width: p.size, height: p.size }),
        ]}
      >
        {p.options?.length ? (
          <Picker
            label={p.title ?? ""}
            selection={p.value}
            onSelectionChange={(v) => p.onChange?.(v as T)}
          >
            {p.options.map((o) => (
              <Text key={o.value} modifiers={[tag(o.value)]}>
                {o.label}
              </Text>
            ))}
          </Picker>
        ) : null}
        {p.actions?.map((a) => (
          <Button
            key={a.label}
            label={a.label}
            systemImage={a.icon?.ios}
            role={a.destructive ? "destructive" : undefined}
            onPress={a.onPress}
          />
        ))}
      </Menu>
    </Host>
  );
}
