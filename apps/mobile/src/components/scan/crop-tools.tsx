import { Pressable, Text } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";

import { SymbolView, type SymbolViewProps } from "@/components/symbol";
import { useRipple } from "@/lib/press";

import { styles } from "./crop-tools.styles";

export function Handle(props: {
  i: number;
  q: { value: number[] };
  active: { value: number };
  held: { value: number };
  fw: number;
  fh: number;
  color: string;
}) {
  const { i, q, active, held, fw, fh } = props;
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: q.value[i * 2]! * fw - 11 },
      { translateY: q.value[i * 2 + 1]! * fh - 11 },
      {
        scale: active.value === i ? 1 + 0.35 * held.value : 1,
      },
    ],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.handle, { backgroundColor: props.color }, style]}
    />
  );
}

export function Edge(props: {
  i: number;
  q: { value: number[] };
  active: { value: number };
  held: { value: number };
  fw: number;
  fh: number;
}) {
  const { i, q, active, held, fw, fh } = props;
  const j = (i + 1) % 4;
  const style = useAnimatedStyle(() => {
    const x1 = q.value[i * 2]! * fw;
    const y1 = q.value[i * 2 + 1]! * fh;
    const x2 = q.value[j * 2]! * fw;
    const y2 = q.value[j * 2 + 1]! * fh;
    const angle = Math.atan2(y2 - y1, x2 - x1);
    return {
      transform: [
        { translateX: (x1 + x2) / 2 - 13 },
        { translateY: (y1 + y2) / 2 - 3 },
        { rotate: `${angle}rad` },
        {
          scale: active.value === 4 + i ? 1 + 0.3 * held.value : 1,
        },
      ],
    };
  });
  return <Animated.View pointerEvents="none" style={[styles.edge, style]} />;
}

export function Tool(props: {
  icon: SymbolViewProps["name"];
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const lightIconRipple = useRipple({
    color: "rgba(255,255,255,0.24)",
    borderless: true,
  });
  return (
    <Pressable
      android_ripple={lightIconRipple}
      onPress={props.onPress}
      disabled={props.disabled}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      style={({ pressed }) => [
        styles.tool,
        {
          opacity: props.disabled
            ? 0.35
            : pressed && !lightIconRipple
              ? 0.6
              : 1,
        },
      ]}
    >
      <SymbolView name={props.icon} size={20} tintColor="#fff" />
      <Text style={styles.toolText}>{props.label}</Text>
    </Pressable>
  );
}
