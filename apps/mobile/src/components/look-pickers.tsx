import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

import { SymbolView } from "@/components/symbol";
import { haptic } from "@/lib/haptics";
import { COLORS, ICON_NAMES, symbolFor } from "@/lib/icons";
import { rippleClip, useRipple } from "@/lib/press";
import { useColors } from "@/lib/theme";

import { styles } from "./look-pickers.styles";

export function ColorPicker(props: {
  value: string;
  onChange: (color: string) => void;
}) {
  const c = useColors();
  const ripple = useRipple();
  return (
    <View style={styles.swatches}>
      {COLORS.map((color) => {
        const on = color.toLowerCase() === props.value.toLowerCase();
        return (
          <Pressable
            android_ripple={ripple}
            key={color}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`Colour ${color}`}
            onPress={() => {
              haptic("select");
              props.onChange(color);
            }}
            style={[
              rippleClip,
              styles.swatch,
              { backgroundColor: color },
              on && { borderColor: c.foreground, borderWidth: 3 },
            ]}
          />
        );
      })}
    </View>
  );
}

export function IconPicker(props: {
  value: string;
  color: string;
  icons?: readonly string[];
  onChange: (icon: string) => void;
}) {
  const c = useColors();
  const ripple = useRipple();
  const all = props.icons ?? ICON_NAMES;
  const [frozen, setFrozen] = useState<string | null>(null);
  const first = frozen ?? props.value;
  const order =
    first && all.includes(first)
      ? [first, ...all.filter((i) => i !== first)]
      : all;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.icons}
    >
      {order.map((icon) => {
        const on = icon === props.value;
        return (
          <Pressable
            android_ripple={ripple}
            key={icon}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={icon.replace(/-/g, " ")}
            onPress={() => {
              haptic("select");
              setFrozen(first);
              props.onChange(icon);
            }}
            style={[
              rippleClip,
              styles.iconCell,
              { backgroundColor: on ? props.color : c.card },
            ]}
          >
            <SymbolView
              name={symbolFor(icon)}
              size={20}
              tintColor={on ? "#fff" : c.foreground}
            />
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
